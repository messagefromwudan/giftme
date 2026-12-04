import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  BOXES,
  CHARITY,
  CUSTOM_BOX_ID,
  RULES,
  boxMinLeadDays,
  editionLabel,
  editionOpenOn,
  getBox,
  type Box,
  type BoxId,
  type Locale,
} from "./catalog";
import { chisinauDate, quote, type Quote } from "./pricing";
import {
  checkCode,
  consumeCode,
  ensureReferralCode,
  normalizeCode,
  normalizeEmail,
  referralCredits,
  spendReferralCredit,
  type CodeRecord,
} from "./codes";
import { db, StoreUnavailableError } from "./db";
import { trustedOrigin } from "./origin";
import type { OrderStatus } from "./status";

export { STATUS_LABEL, type OrderStatus } from "./status";

// ---------- Checkout window ----------

/**
 * The one switch for online ordering (website, agent API, MCP, /agent-demo): open only when
 * CHECKOUT_OPEN is exactly "true". Unset or any other value keeps checkout closed. Changing it
 * needs a redeploy (Vercel reads environment variables at deploy time).
 */
export function checkoutOpen(): boolean {
  return process.env.CHECKOUT_OPEN?.trim() === "true";
}

export const CHECKOUT_CLOSED_MESSAGE = "Online ordering is closed at the moment. Quotes still work; please try again later.";

// ---------- Input validation (all text is untrusted) ----------

// Strip control characters (keep newlines in multi-line fields) and trim.
const clean = (multiline: boolean) => (v: string) =>
  v
    .replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, "")
    .trim();
const text = (max: number, min = 0, multiline = false) =>
  z.string().transform(clean(multiline)).pipe(z.string().min(min).max(max));
const optionalText = (max: number, multiline = false) => text(max, 0, multiline).optional().default("");

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Earliest and latest delivery date for these items: the slowest box sets the minimum
 *  (GM-09 needs RULES.custom.minLeadDays, every other box RULES.delivery.minLeadDays), and a
 *  limited edition with a deliverBy date sets the latest (BOX 2027: 31 December 2026). */
export function deliveryDateBounds(now = new Date(), items: { boxId: string }[] = []) {
  const today = chisinauDate(now);
  const minDays = Math.max(
    RULES.delivery.minLeadDays,
    ...items.map((i) => {
      const box = getBox(i.boxId);
      return box ? boxMinLeadDays(box) : 0;
    }),
  );
  const deliverBy = items
    .map((i) => getBox(i.boxId)?.limited?.deliverBy)
    .filter((d): d is string => Boolean(d))
    .sort()[0];
  const max = addDays(today, RULES.delivery.maxLeadDays);
  return { min: addDays(today, minDays), max: deliverBy && deliverBy < max ? deliverBy : max, minLeadDays: minDays };
}

export const orderInputSchema = z
  .object({
    lang: z.enum(["ro", "en"]).default("ro"),
    items: z
      .array(z.object({ boxId: z.string().max(10), quantity: z.number().int().min(1).max(RULES.maxBoxesPerOrder) }))
      .min(1)
      .max(BOXES.length),
    buyer: z.object({
      name: text(80, 2),
      email: z.email().max(120).transform(normalizeEmail),
      phone: text(20, 6).refine((p) => /^\+?[\d\s()-]{6,20}$/.test(p), "invalid_phone"),
    }),
    // Recipient, personalization and delivery are required unless the order is a "Box Caritabil"
    // donation (checked in superRefine): a donated box has no name and isn't delivered to the buyer.
    recipient: z.object({ name: optionalText(80) }).prefault({}),
    personalization: z
      .object({
        occasion: optionalText(80),
        engraving: optionalText(60),
        labels: optionalText(600, true),
        /** Team/class orders: names or logo notes for individual boxes. */
        perBoxNames: optionalText(2000, true),
      })
      .prefault({}),
    delivery: z
      .object({
        zone: z.enum(["chisinau", "moldova"]).default("chisinau"),
        city: optionalText(60),
        address: optionalText(200),
        date: z.string().max(10).optional().default(""),
      })
      .prefault({}),
    /** Required, except on charity orders (always "transfer" there). */
    payment: z.enum(["cash", "transfer"]).optional(),
    /** "Box Caritabil": GiftMe donates the boxes through CEEF's «Cutia Speranței» (see CHARITY). */
    charity: z.boolean().optional(),
    /** Charity orders only: the anonymous postcard; empty = CHARITY.defaultCard. */
    charityCard: optionalText(200, true),
    customGift: z.object({ idea: text(300, 3, true) }).optional(),
    code: z.string().max(40).transform(normalizeCode).optional(),
    notes: optionalText(500, true),
    acceptTerms: z.literal(true),
    acceptCustomTerms: z.boolean().optional(),
  })
  .superRefine((o, ctx) => {
    if (!o.charity) {
      if (o.recipient.name.length < 1) ctx.addIssue({ code: "custom", path: ["recipient", "name"], message: "required" });
      if (o.delivery.address.length < 5) ctx.addIssue({ code: "custom", path: ["delivery", "address"], message: "required" });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(o.delivery.date))
        ctx.addIssue({ code: "custom", path: ["delivery", "date"], message: "required" });
      if (!o.payment) ctx.addIssue({ code: "custom", path: ["payment"], message: "required" });
    }
    const hasCustom = o.items.some((i) => i.boxId.toUpperCase() === CUSTOM_BOX_ID);
    if (hasCustom && !o.customGift) ctx.addIssue({ code: "custom", path: ["customGift", "idea"], message: "required" });
    if (hasCustom && o.acceptCustomTerms !== true)
      ctx.addIssue({ code: "custom", path: ["acceptCustomTerms"], message: "required" });
    if (!o.charity && o.delivery.zone === "moldova" && o.delivery.city.length < 2)
      ctx.addIssue({ code: "custom", path: ["delivery", "city"], message: "required" });
  })
  // A donated box is made without a name and goes to CEEF, not to an address; it can't be paid on
  // delivery to the buyer, so it is paid by transfer. Whatever was sent for those fields is dropped.
  .transform((o) =>
    o.charity
      ? {
          ...o,
          recipient: { name: "" },
          personalization: { occasion: "", engraving: "", labels: "", perBoxNames: "" },
          delivery: { zone: "chisinau" as const, city: "", address: "", date: "" },
          payment: "transfer" as const,
          charityCard: o.charityCard || CHARITY.defaultCard,
        }
      : { ...o, payment: o.payment ?? ("transfer" as const), charityCard: "" },
  );

export type OrderInput = z.input<typeof orderInputSchema>;
export type ValidOrderInput = z.output<typeof orderInputSchema>;

// ---------- Order model ----------

export type OrderSource = "web" | "agent_api" | "mcp" | "onsite_agent";
export type GiftQuoteStatus = "awaiting_quote" | "quoted" | "paid" | "bought";

export type Order = {
  id: string;
  /** Secret for tracking links (read-only). Never shown in lists or exports. */
  token: string;
  /**
   * Agent orders only: secret for the "confirm this order" link, sent ONLY to the buyer's inbox.
   * Separate from `token` because agents receive the tracking token and must not self-approve.
   */
  approvalToken?: string;
  createdAt: string;
  updatedAt: string;
  lang: Locale;
  source: OrderSource;
  /** The (trusted) site the order was placed on; links in emails point back to it. */
  siteOrigin?: string;
  simulated: true;
  status: OrderStatus;
  history: { status: OrderStatus; at: string; by: string; note?: string }[];
  buyer: ValidOrderInput["buyer"];
  recipient: ValidOrderInput["recipient"];
  personalization: ValidOrderInput["personalization"];
  delivery: ValidOrderInput["delivery"];
  payment: ValidOrderInput["payment"];
  notes: string;
  quote: Quote;
  /** The code the customer entered and whether it won (offers never stack). */
  code?: { code: string; type?: CodeRecord["type"]; applied: boolean; rejected?: string };
  customGift?: {
    idea: string;
    status: GiftQuoteStatus;
    /** Human quote in MDL, set in the admin dashboard. */
    amount?: number;
    needsCoordinatorApproval?: boolean;
    coordinatorApproved?: boolean;
  };
  /** The buyer's own REFER A FRIEND code, issued when the order is confirmed. */
  referralCode?: string;
  /** "Box Caritabil": GiftMe donates the boxes through CEEF; recipient and delivery stay empty.
   *  Stored in orders.data (data->>'charity' = 'true'); quote.charity holds GiftMe's +10%. */
  charity?: true;
  /** Charity orders: the anonymous postcard text. */
  charityCard?: string;
  /** Limited editions in the order: the numbers printed on the boxes (Nr. 07/50), given when the
   *  order is confirmed and given back if it is cancelled. */
  editions?: OrderEdition[];
  emails: Partial<Record<"admin" | "customer" | "approval" | "status", string>>;
};

export type OrderEdition = { boxId: BoxId; name: string; numbers: number[]; total: number };

/** "Nr. 07/50, Nr. 08/50" */
export const editionNumbersText = (e: OrderEdition) => e.numbers.map((n) => editionLabel(n, e.total)).join(", ");

export class OrderError extends Error {
  constructor(
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "OrderError";
  }
}

const now = () => new Date().toISOString();

export async function getOrder(id: string) {
  const norm = id.trim().toUpperCase();
  if (!/^GM-\d{1,9}$/.test(norm)) return null;
  return db().getOrder(norm);
}

async function saveOrder(order: Order) {
  order.updatedAt = now();
  await db().saveOrder(order);
}

export async function listOrders(limit = 500): Promise<Order[]> {
  return db().listOrders(limit);
}

/** Admin "Caritabil" filter: boxes donated and GiftMe's own +10%, cancelled orders left out. */
export function charityTotals(orders: Order[]) {
  const live = orders.filter((o) => o.charity && o.status !== "cancelled");
  return {
    orders: live.length,
    boxes: live.reduce((n, o) => n + o.quote.boxCount, 0),
    giftMeAdds: live.reduce((n, o) => n + (o.quote.charity?.giftMeAdds ?? 0), 0),
  };
}

/** Tracking: either the secret token from the link, or order number + buyer email. */
export async function findOrderForCustomer(id: string, proof: { token?: string; email?: string }) {
  const order = await getOrder(id);
  if (!order) return null;
  if (proof.token && safeEqual(proof.token, order.token)) return order;
  if (proof.email && normalizeEmail(proof.email) === order.buyer.email) return order;
  return null;
}

/** Approval: only the secret from the buyer's email works, never the tracking token. */
export async function findOrderForApproval(id: string, approvalToken: string) {
  const order = await getOrder(id);
  if (!order?.approvalToken || !safeEqual(approvalToken, order.approvalToken)) return null;
  return order;
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// ---------- Limited editions (stock and numbers in the database) ----------

/** The limited-edition boxes in these items, with the quantity of each. */
function limitedLines(items: { boxId: string; quantity: number }[]): { box: Box; quantity: number }[] {
  const out = new Map<string, { box: Box; quantity: number }>();
  for (const i of items) {
    const box = getBox(i.boxId);
    if (!box?.limited) continue;
    const cur = out.get(box.id);
    out.set(box.id, { box, quantity: (cur?.quantity ?? 0) + i.quantity });
  }
  return [...out.values()];
}

function editionClosedError(box: Box) {
  return new OrderError("EDITION_CLOSED", `${box.name} (${box.id}) could be ordered until ${box.limited!.ordersUntil} (Chișinău time)`);
}

function soldOutError(box: Box, remaining: number) {
  return new OrderError(
    "SOLD_OUT",
    remaining > 0
      ? `Only ${remaining} of ${box.limited!.total} ${box.name} (${box.id}) left`
      : `${box.name} (${box.id}) is sold out`,
    { boxId: box.id, remaining },
  );
}

/** Live stock of every limited edition (the site shows "au mai rămas X din 50"). */
export async function editionStocks(now = new Date()) {
  const today = chisinauDate(now);
  return Promise.all(
    BOXES.filter((b) => b.limited).map(async (b) => {
      const { total, remaining } = await db().editionStock(b.id);
      return { boxId: b.id, total, remaining, ordersUntil: b.limited!.ordersUntil, open: editionOpenOn(b, today) && remaining > 0 };
    }),
  );
}

/** Throws EDITION_CLOSED / SOLD_OUT when a limited edition in these items can't be ordered now.
 *  A check only: the numbers are taken when the order is confirmed (claimEditions). */
export async function assertEditionsAvailable(items: { boxId: string; quantity: number }[], now = new Date()) {
  const today = chisinauDate(now);
  for (const { box, quantity } of limitedLines(items)) {
    if (!editionOpenOn(box, today)) throw editionClosedError(box);
    const { remaining } = await db().editionStock(box.id);
    if (remaining < quantity) throw soldOutError(box, remaining);
  }
}

/** Gives the order its edition numbers (all or nothing). Throws EDITION_CLOSED or SOLD_OUT.
 *  `anyDate`: the admin bringing back a cancelled order may do it after the last day. */
async function claimEditions(order: Order, now = new Date(), anyDate = false) {
  const lines = limitedLines(order.quote.lines);
  if (lines.length === 0 || order.editions?.length) return;
  const today = chisinauDate(now);
  if (!anyDate) for (const { box } of lines) if (!editionOpenOn(box, today)) throw editionClosedError(box);
  const editions: OrderEdition[] = [];
  for (const { box, quantity } of lines) {
    const numbers = await db().claimEdition(box.id, order.id, quantity);
    if (!numbers) {
      for (const e of editions) await db().releaseEdition(e.boxId, order.id);
      const { remaining } = await db().editionStock(box.id);
      throw soldOutError(box, remaining);
    }
    const { total } = await db().editionStock(box.id);
    editions.push({ boxId: box.id, name: box.name, numbers, total });
  }
  order.editions = editions;
}

/** Gives the numbers back (order cancelled), so the next order can take them. */
async function releaseEditions(order: Order) {
  if (!order.editions?.length) return;
  for (const e of order.editions) await db().releaseEdition(e.boxId, order.id);
  order.editions = undefined;
}

// ---------- Quotes with codes and credits resolved ----------

export type PricedOrder = {
  quote: Quote;
  code?: Order["code"];
  codeRecord?: CodeRecord;
  usesCredit: boolean;
};

/** Validates the code and credit against the database, then prices on the server. */
export async function priceOrder(
  input: {
    items: { boxId: string; quantity: number }[];
    zone: "chisinau" | "moldova";
    code?: string;
    email?: string;
    charity?: boolean;
  },
  excludeOrderId?: string,
): Promise<PricedOrder> {
  let codeRecord: CodeRecord | undefined;
  let code: Order["code"];
  let credit = false;
  try {
    if (input.code) {
      const check = await checkCode(input.code, input.email ?? "", new Date(), excludeOrderId);
      if (check.ok) codeRecord = check.record;
      else code = { code: input.code, applied: false, rejected: check.reason };
    }
    credit = input.email ? (await referralCredits(input.email)) > 0 : false;
  } catch (e) {
    // Without storage the cart can still be priced; codes and credits just can't be checked.
    if (!(e instanceof StoreUnavailableError)) throw e;
    if (input.code) code = { code: input.code, applied: false, rejected: "unavailable" };
  }
  const q = quote({
    items: input.items,
    zone: input.zone,
    code: codeRecord ? { type: codeRecord.type, code: codeRecord.code } : undefined,
    referralCredit: credit,
    charity: input.charity,
  });
  if (codeRecord) code = { code: codeRecord.code, type: codeRecord.type, applied: q.offerSource === "code" };
  return { quote: q, code, codeRecord, usesCredit: q.offerSource === "credit" };
}

// ---------- Create / confirm ----------

export async function createOrder(
  raw: unknown,
  opts: { source: OrderSource; idempotencyKey?: string; now?: Date; siteOrigin?: string },
): Promise<{ order: Order; replayed: boolean }> {
  const parsed = orderInputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new OrderError("INVALID_INPUT", "Some fields are missing or invalid", z.flattenError(parsed.error));
  }
  const input = parsed.data;
  // Box Caritabil is a website option only (it isn't part of the agent API or MCP).
  if (input.charity && opts.source !== "web") {
    throw new OrderError("CHARITY_WEB_ONLY", "Box Caritabil can be chosen only on the website");
  }

  // Limited editions first: past the last day or not enough left → EDITION_CLOSED / SOLD_OUT
  // (after the last day no delivery date fits either, and "closed" is the clearer answer).
  await assertEditionsAvailable(input.items, opts.now);

  const bounds = deliveryDateBounds(opts.now, input.items);
  if (!input.charity && (input.delivery.date < bounds.min || input.delivery.date > bounds.max)) {
    const why = bounds.minLeadDays > RULES.delivery.minLeadDays
      ? ` (YOUR BOX GM-09 needs at least ${bounds.minLeadDays} days)`
      : "";
    throw new OrderError("INVALID_DATE", `Delivery date must be between ${bounds.min} and ${bounds.max}${why}`, bounds);
  }

  // Idempotency: the same key always returns the same order.
  const idemKey = opts.idempotencyKey ? opts.idempotencyKey.slice(0, 100) : undefined;
  if (idemKey) {
    const existingId = await db().idempotentOrderId(idemKey);
    if (existingId) {
      const existing = await getOrder(existingId);
      if (existing) return { order: existing, replayed: true };
    }
  }

  const priced = await priceOrder({
    items: input.items,
    zone: input.delivery.zone,
    code: input.code,
    email: input.buyer.email,
    charity: input.charity,
  });

  const id = await db().nextOrderId();
  if (idemKey) {
    const owner = await db().claimIdempotencyKey(idemKey, id);
    if (owner !== id) {
      // A concurrent request with the same key won the race; return its order.
      const winner = await getOrder(owner);
      if (winner) return { order: winner, replayed: true };
      throw new OrderError("IN_PROGRESS", "The same order is already being placed; retry in a moment");
    }
  }

  const needsApproval = opts.source !== "web";
  const status: OrderStatus = needsApproval ? "awaiting_approval" : "received";
  const createdAt = now();
  const order: Order = {
    id,
    token: randomBytes(18).toString("base64url"),
    ...(needsApproval ? { approvalToken: randomBytes(24).toString("base64url") } : {}),
    createdAt,
    updatedAt: createdAt,
    lang: input.lang,
    source: opts.source,
    ...(trustedOrigin(opts.siteOrigin) ? { siteOrigin: trustedOrigin(opts.siteOrigin) } : {}),
    simulated: true,
    status,
    history: [{ status, at: createdAt, by: opts.source }],
    buyer: input.buyer,
    recipient: input.recipient,
    personalization: input.personalization,
    delivery: input.delivery,
    payment: input.payment,
    notes: input.notes,
    quote: priced.quote,
    code: priced.code,
    customGift: input.customGift ? { idea: input.customGift.idea, status: "awaiting_quote" } : undefined,
    ...(input.charity ? { charity: true as const, charityCard: input.charityCard } : {}),
    emails: {},
  };

  // Website orders are confirmed at once, so they take their edition numbers now, before the row is
  // written (an order that can't get them is never saved). Agent orders take them on approval.
  if (!needsApproval) await claimEditions(order, opts.now);
  try {
    await db().insertOrder(order);
  } catch (e) {
    await releaseEditions(order);
    throw e;
  }

  // Orders placed by AI agents wait for the human to approve them by email.
  if (!needsApproval) await confirmOrder(order, "web");
  return { order, replayed: false };
}

/**
 * Moves an order to "received": consumes the winning code or credit (re-validated now),
 * re-prices if the code is no longer valid, and issues the buyer's own referral code.
 */
export async function confirmOrder(order: Order, by: string): Promise<Order> {
  if (order.status !== "awaiting_approval" && order.history.length > 1) return order;

  // An agent order takes its limited-edition numbers when the buyer approves it. If the edition
  // sold out or closed meanwhile, the order is cancelled (nothing was consumed yet) and the error
  // goes back to the approval page.
  if (order.status === "awaiting_approval") {
    try {
      await claimEditions(order);
    } catch (e) {
      if (e instanceof OrderError && (e.code === "SOLD_OUT" || e.code === "EDITION_CLOSED")) {
        await updateStatus(order, "cancelled", by, e.code === "SOLD_OUT" ? "Ediție limitată epuizată" : "Ediție limitată închisă");
      }
      throw e;
    }
  }

  if (order.code?.applied || order.quote.offerSource === "credit") {
    const priced = await priceOrder(
      {
        items: order.quote.lines.map((l) => ({ boxId: l.boxId, quantity: l.quantity })),
        zone: order.delivery.zone,
        code: order.code?.code,
        email: order.buyer.email,
        charity: order.charity,
      },
      order.id,
    );
    let ok = true;
    if (priced.quote.offerSource === "code" && priced.codeRecord) ok = await consumeCode(priced.codeRecord, order.id);
    if (priced.quote.offerSource === "credit") ok = await spendReferralCredit(order.buyer.email);
    order.quote = ok
      ? priced.quote
      : (await priceOrder({
          items: order.quote.lines.map((l) => ({ boxId: l.boxId, quantity: l.quantity })),
          zone: order.delivery.zone,
          charity: order.charity,
        })).quote;
    order.code = priced.code && { ...priced.code, applied: ok && priced.quote.offerSource === "code" };
  }

  order.referralCode = await ensureReferralCode(order.buyer.email);
  if (order.status === "awaiting_approval") {
    order.status = "received";
    order.history.push({ status: "received", at: now(), by });
  }
  await saveOrder(order);
  return order;
}

export async function updateStatus(order: Order, status: OrderStatus, by: string, note?: string) {
  if (order.status === status) return order;
  // Limited editions: a cancelled order gives its numbers back; bringing it back takes new ones
  // (SOLD_OUT if none are left). An agent order still awaiting approval holds none yet.
  if (status === "cancelled" && order.editions?.length) {
    const freed = order.editions.map(editionNumbersText).join(", ");
    await releaseEditions(order);
    note = [note, `Numere eliberate: ${freed}`].filter(Boolean).join(" · ");
  } else if (order.status === "cancelled" && status !== "awaiting_approval" && limitedLines(order.quote.lines).length) {
    await claimEditions(order, new Date(), true);
    const got = order.editions?.map(editionNumbersText).join(", ");
    if (got) note = [note, `Numere noi: ${got}`].filter(Boolean).join(" · ");
  }
  order.status = status;
  order.history.push({ status, at: now(), by, note });
  await saveOrder(order);
  return order;
}

export async function setGiftQuote(order: Order, amount: number, by: string) {
  if (!order.customGift) throw new OrderError("NOT_CUSTOM", "Order has no GM-09 gift");
  order.customGift.amount = Math.round(amount);
  order.customGift.status = "quoted";
  order.customGift.needsCoordinatorApproval = amount > RULES.custom.maxGiftValueWithoutApproval;
  order.history.push({ status: order.status, at: now(), by, note: `GM-09 gift quoted: ${Math.round(amount)} MDL` });
  await saveOrder(order);
  return order;
}

export async function patchOrder(order: Order, patch: (o: Order) => void) {
  patch(order);
  await saveOrder(order);
  return order;
}
