// Server-side pricing. The only place where offers and delivery are computed.
// Clients (the site, external agents, MCP, the on-site agent) send box IDs and quantities;
// they never send prices or discounts.

import {
  ADVENT,
  BOXES,
  CHARITY,
  CUSTOM_BOX_ID,
  OFFERS,
  RULES,
  activeAdventDays,
  adventCovers,
  adventDayOn,
  adventOfferName,
  adventTypes,
  adventWindow,
  boxOnSaleOn,
  charityAllowed,
  chisinauDate,
  editionOpenOn,
  getBox,
  type AdventDay,
  type AdventFieldId,
  type AdventType,
  type BoxId,
  type OfferId,
  type Text,
} from "./catalog";
import { adventDetails, adventSticker } from "./advent-text";

export { chisinauDate };

export type Zone = "chisinau" | "moldova";

export type QuoteInput = {
  items: { boxId: string; quantity: number }[];
  zone: Zone;
  /** A discount code that the caller has ALREADY validated against the database. */
  code?: QuoteCode;
  /** The buyer has an unused REFER A FRIEND credit (−50 MDL) earned by referring someone. */
  referralCredit?: boolean;
  /** "Box Caritabil": GiftMe donates the boxes through CEEF (see CHARITY in catalog.ts). Only while
   *  the campaign runs and only when every box is eligible; otherwise CHARITY_NOT_AVAILABLE. */
  charity?: boolean;
  /** Advent facts the caller looked up in the database (see priceOrder in orders.ts). */
  advent?: {
    /** The buyer has no earlier order (by email and phone): the new_customer days apply. */
    newCustomer?: boolean;
    /** Limited Advent offers already used up (first_orders counters), e.g. "FIRST:2026-12-14". */
    exhausted?: string[];
    /** referral_pair: the team confirmed in the admin that this order and another named each other. */
    pairConfirmed?: boolean;
    /** The chosen delivery date (vouchers valid only for some delivery dates). */
    deliveryDate?: string;
  };
  /** Defaults to now; injectable for tests. */
  now?: Date;
};

/** A code the caller validated. ADVENT: a promo code of an Advent day (percent and boxes come from
 *  that day). VOUCHER: a code issued after an Advent order, for a later period. */
export type QuoteCode =
  | { type: "PASS_IT_ON" | "REFERRAL"; code: string }
  | { type: "ADVENT"; code: string; day: string }
  | ({ type: "VOUCHER"; code: string } & VoucherTerms);

export type VoucherTerms = {
  percent: number;
  boxIds: readonly string[];
  validFrom: string;
  validUntil: string;
  deliveryFrom?: string;
  deliveryUntil?: string;
};

/** What an Advent day gives an order besides money off. Not discounts: they come with any offer. */
export type AdventPerk = { date: string; name: string } & (
  | { kind: "gift"; text: Text; fields: AdventFieldId[] }
  | { kind: "free_delivery"; secondAddress: boolean }
  | ({ kind: "voucher" } & VoucherTerms)
  | { kind: "delivery_date"; deliveryDate: string }
  /** referral_pair: −percent once the team confirms the pair (confirmed = already applied). */
  | { kind: "pair"; percent: number; confirmed: boolean }
);

export type QuoteLine = {
  boxId: BoxId;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  /** GM-09: unitPrice is the service fee; the gift is quoted separately by the team. */
  giftQuotedSeparately?: true;
};

export type Quote = {
  currency: "MDL";
  lines: QuoteLine[];
  boxCount: number;
  subtotal: number;
  offer: { id: OfferId; name: string; discount: number } | null;
  /** What the winning offer came from: "code" and "credit" are consumed when the order is placed. */
  offerSource: OfferSource | null;
  discountedSubtotal: number;
  delivery: { fee: number; reason: DeliveryReason };
  total: number;
  /** True when the order contains GM-09: total excludes the gift, which a human quotes later. */
  customGiftPending: boolean;
  /** "Box Caritabil" orders only: what GiftMe adds to the donation from its own money. Not part of
   *  `total` (the customer pays nothing extra). Absent on every other order. */
  charity?: { partner: "CEEF"; percent: number; giftMeAdds: number };
  /** Advent extras for this order (gift notes, free delivery, vouchers, fixed delivery date, pairs). */
  adventPerks?: AdventPerk[];
  /** The winning offer is a limited Advent offer (first_orders): the order must claim one of the
   *  `limit` places when it is confirmed, or be priced again without it. */
  adventClaim?: { key: string; limit: number };
};

/** "quantity" and "advent" cost nothing; "code" and "credit" are used up when the order is placed. */
export type OfferSource = "quantity" | "advent" | "code" | "credit";
// "advent" with Quote.adventClaim (first_orders) takes a place when the order is confirmed.

export type DeliveryReason =
  | "free_over_threshold_chisinau"
  | "advent_free_delivery"
  | "included_in_custom_box"
  | "charity_donation"
  | "standard_fee";

export type QuoteErrorCode =
  | "EMPTY_ORDER"
  | "UNKNOWN_BOX"
  | "INVALID_QUANTITY"
  | "TOO_MANY_BOXES"
  | "ZONE_NOT_SERVED"
  | "CUSTOM_BOX_CHISINAU_ONLY"
  | "CHARITY_NOT_AVAILABLE"
  | "EDITION_CLOSED"
  | "NOT_ON_SALE";

export class QuoteError extends Error {
  constructor(
    public code: QuoteErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "QuoteError";
  }
}

export function offersActive(now: Date): boolean {
  return chisinauDate(now) <= RULES.offersValidUntil;
}

const offerById = (id: OfferId) => OFFERS.find((o) => o.id === id)!;

function quantityOffer(boxCount: number): "DUO" | "TRIO" | "ECHIPA" | null {
  if (boxCount >= 10) return "ECHIPA";
  if (boxCount >= 3) return "TRIO";
  if (boxCount === 2) return "DUO";
  return null;
}

/** ADVENT: round(price × quantity × percent / 100), on the advent box's lines only. */
export function adventDiscount(unitPrice: number, quantity: number, percent: number): number {
  return Math.min(Math.round((unitPrice * quantity * percent) / 100), unitPrice * quantity);
}

type Line = { boxId: string; unitPrice: number; quantity: number };

const percentOn = (lines: Line[], percent: number) => lines.reduce((s, l) => s + adventDiscount(l.unitPrice, l.quantity, percent), 0);
const countOf = (lines: Line[]) => lines.reduce((n, l) => n + l.quantity, 0);

/** The order's lines that the Advent day is about. */
export const adventLines = <L extends Line>(day: AdventDay, lines: L[]) => lines.filter((l) => adventCovers(day, l.boxId));

type AdventCtx = { newCustomer: boolean; pairConfirmed: boolean };

/** Whether the order meets the day's conditions: one of its boxes, requiresBox, requiresOtherBox,
 *  minBoxes and, on new_customer days, a first order. The time window is checked by the caller. */
export function adventQualifies(day: AdventDay, lines: Line[], ctx: AdventCtx): boolean {
  if (day.instagramOnly) return false;
  const eligible = adventLines(day, lines);
  if (eligible.length === 0) return false;
  if (day.requiresBox && !lines.some((l) => l.boxId === day.requiresBox)) return false;
  if (day.requiresOtherBox && !lines.some((l) => !adventCovers(day, l.boxId))) return false;
  if (day.minBoxes && countOf(eligible) < day.minBoxes) return false;
  if (day.discount?.type === "new_customer" && !ctx.newCustomer) return false;
  return true;
}

/** The day's discount for this order (0 when it gives none), assuming the order qualifies.
 *  promo_code days discount only through their code (see quote). */
export function adventDayDiscount(day: AdventDay, lines: Line[], ctx: AdventCtx): number {
  const d = day.discount;
  if (!d) return 0;
  const eligible = adventLines(day, lines);
  switch (d.type) {
    case "percent":
    case "new_customer":
      return percentOn(eligible, d.percent);
    case "referral_pair":
      return ctx.pairConfirmed ? percentOn(eligible, d.percent) : 0;
    case "promo_code":
      return 0;
    case "bundle_percent":
      return countOf(eligible) >= d.minBoxes ? percentOn(eligible, d.percent) : 0;
    case "nth_item_percent": {
      if (countOf(eligible) < d.n) return 0;
      const cheapest = Math.min(...eligible.map((l) => l.unitPrice));
      return adventDiscount(cheapest, 1, d.percent);
    }
    case "fixed_price":
      return eligible.reduce((s, l) => s + Math.max(0, l.unitPrice - d.price) * l.quantity, 0);
  }
}

/** The key of a limited Advent offer's counter (first_orders). */
export const firstOrdersKey = (day: AdventDay) => `FIRST:${day.date}`;

function discountFor(id: Exclude<OfferId, "ADVENT" | "VOUCHER">, subtotal: number): number {
  const o = offerById(id);
  const raw = o.percent ? Math.round((subtotal * o.percent) / 100) : (o.amount ?? 0);
  return Math.min(raw, subtotal);
}

/** Delivery fee. Free in Chișinău only when the subtotal after discount is STRICTLY over the
 *  threshold (exactly 800 MDL pays the fee); never free elsewhere in Moldova. */
export function deliveryFor(zone: Zone, discountedSubtotal: number, onlyCustom = false): Quote["delivery"] {
  if (zone === "chisinau" && onlyCustom) return { fee: 0, reason: "included_in_custom_box" };
  if (zone === "chisinau" && discountedSubtotal > RULES.delivery.freeOverChisinau) {
    return { fee: 0, reason: "free_over_threshold_chisinau" };
  }
  return { fee: RULES.delivery.fee, reason: "standard_fee" };
}

export function quote(input: QuoteInput): Quote {
  const now = input.now ?? new Date();

  // Merge duplicate lines and validate.
  const merged = new Map<BoxId, number>();
  for (const item of input.items) {
    const box = BOXES.find((b) => b.id === String(item.boxId).trim().toUpperCase());
    if (!box) throw new QuoteError("UNKNOWN_BOX", `Unknown box id: ${String(item.boxId).slice(0, 20)}`);
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new QuoteError("INVALID_QUANTITY", `Quantity for ${box.id} must be a whole number ≥ 1`);
    }
    merged.set(box.id, (merged.get(box.id) ?? 0) + item.quantity);
  }
  if (merged.size === 0) throw new QuoteError("EMPTY_ORDER", "The order has no boxes");

  const lines: QuoteLine[] = BOXES.filter((b) => merged.has(b.id)).map((b) => {
    const quantity = merged.get(b.id)!;
    return {
      boxId: b.id,
      name: b.name,
      unitPrice: b.price,
      quantity,
      lineTotal: b.price * quantity,
      ...(b.custom ? { giftQuotedSeparately: true as const } : {}),
    };
  });

  // Limited editions can be ordered only until their last day (Chișinău time). The stock itself is
  // in the database and is checked when the order is placed (see orders.ts).
  const today = chisinauDate(now);
  for (const b of BOXES) {
    if (merged.has(b.id) && b.limited && !editionOpenOn(b, today)) {
      throw new QuoteError("EDITION_CLOSED", `${b.name} (${b.id}) could be ordered until ${b.limited.ordersUntil} (Chișinău time)`);
    }
  }

  // A box with sellOn (the Advent "Cutia mister") exists only on its days.
  for (const b of BOXES) {
    if (merged.has(b.id) && !boxOnSaleOn(b, today)) {
      throw new QuoteError("NOT_ON_SALE", `${b.name} (${b.id}) can be ordered only from ${b.sellOn!.from} to ${b.sellOn!.until} (Chișinău time)`);
    }
  }

  const boxCount = lines.reduce((n, l) => n + l.quantity, 0);
  if (boxCount > RULES.maxBoxesPerOrder) {
    throw new QuoteError(
      "TOO_MANY_BOXES",
      `Orders above ${RULES.maxBoxesPerOrder} boxes are arranged by email`,
    );
  }

  const hasCustom = merged.has(CUSTOM_BOX_ID);
  const onlyCustom = hasCustom && merged.size === 1;
  if (input.charity && !charityAllowed([...merged.keys()], today)) {
    throw new QuoteError(
      "CHARITY_NOT_AVAILABLE",
      `Box Caritabil is available until ${CHARITY.endsOn} (Chișinău time), only for ${CHARITY.boxIds.join(", ")}, and every box in the order must be one of them`,
    );
  }
  // A donated box is not delivered to the buyer: no zone rules, no delivery fee.
  if (input.zone === "moldova" && !input.charity) {
    if (hasCustom && !RULES.custom.deliversOutsideChisinau) {
      throw new QuoteError(
        "CUSTOM_BOX_CHISINAU_ONLY",
        "YOUR BOX (GM-09) surprise delivery is available only in Chișinău",
      );
    }
    if (!RULES.delivery.deliversOutsideChisinau) {
      throw new QuoteError("ZONE_NOT_SERVED", "We currently deliver only in Chișinău");
    }
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);

  // Offers never stack: compute every applicable one and keep the best.
  // On a tie, the earlier candidate wins: quantity and advent offers first, so codes and credits
  // are not used up (and a limited Advent place is not taken when DUO saves as much).
  let offer: Quote["offer"] = null;
  let offerSource: OfferSource | null = null;
  let adventClaim: Quote["adventClaim"];
  const perks: AdventPerk[] = [];
  if (offersActive(now)) {
    const candidates: { id: OfferId; name: string; discount: number; source: OfferSource; claim?: Quote["adventClaim"] }[] = [];
    const named = (id: Exclude<OfferId, "ADVENT" | "VOUCHER">, source: OfferSource) =>
      candidates.push({ id, name: offerById(id).name, discount: discountFor(id, subtotal), source });
    const q = quantityOffer(boxCount);
    if (q) named(q, "quantity");

    // December Advent calendar: every day whose offer runs now (a time window may overlap the next day).
    const ctx: AdventCtx = { newCustomer: input.advent?.newCustomer === true, pairConfirmed: input.advent?.pairConfirmed === true };
    const exhausted = new Set(input.advent?.exhausted ?? []);
    for (const day of activeAdventDays(now)) {
      if (!adventQualifies(day, lines, ctx)) continue;
      const name = adventOfferName(day.date);
      const key = day.firstOrders ? firstOrdersKey(day) : undefined;
      const discount = adventDayDiscount(day, lines, ctx);
      if (discount > 0 && !(key && exhausted.has(key))) {
        candidates.push({ id: "ADVENT", name, discount, source: "advent", ...(key ? { claim: { key, limit: day.firstOrders! } } : {}) });
      }
      perks.push(...adventPerksOf(day, name, input, ctx));
    }

    if (input.code?.type === "ADVENT") {
      // An Advent promo code works only while its day's offer runs, on that day's boxes.
      const code = input.code;
      const day = activeAdventDays(now).find((d) => d.date === code.day && d.discount?.type === "promo_code");
      if (day && day.discount?.type === "promo_code" && adventQualifies(day, lines, ctx)) {
        candidates.push({ id: "ADVENT", name: adventOfferName(day.date), discount: percentOn(adventLines(day, lines), day.discount.percent), source: "code" });
      }
    } else if (input.code?.type === "VOUCHER") {
      const v = input.code;
      candidates.push({ id: "VOUCHER", name: `VOUCHER ${v.code}`, discount: voucherDiscount(v, lines, today, input.advent?.deliveryDate), source: "code" });
    } else if (input.code) {
      named(input.code.type, "code");
    }
    if (input.referralCredit) named("REFERRAL", "credit");
    // A "Box Caritabil" donation is always paid at full price (GiftMe already adds +10%): no offer
    // of any kind (DUO, TRIO, ECHIPĂ, Advent, codes, credits), so no code or credit is used up.
    // From the Advent days it gets only the voucher for later (see adventPerksOf).
    for (const c of input.charity ? [] : candidates) {
      if (c.discount > 0 && (!offer || c.discount > offer.discount)) {
        offer = { id: c.id, name: c.name, discount: c.discount };
        offerSource = c.source;
        adventClaim = c.claim;
      }
    }
  }

  const discountedSubtotal = subtotal - (offer?.discount ?? 0);

  const adventFree = perks.some((p) => p.kind === "free_delivery");
  const delivery: Quote["delivery"] = input.charity
    ? { fee: 0, reason: "charity_donation" }
    : onlyCustom && input.zone === "chisinau"
      ? deliveryFor(input.zone, discountedSubtotal, onlyCustom)
      : adventFree
        ? { fee: 0, reason: "advent_free_delivery" }
        : deliveryFor(input.zone, discountedSubtotal, onlyCustom);

  return {
    currency: "MDL",
    lines,
    boxCount,
    subtotal,
    offer,
    offerSource,
    discountedSubtotal,
    delivery,
    total: discountedSubtotal + delivery.fee,
    customGiftPending: hasCustom,
    ...(input.charity ? { charity: { partner: "CEEF" as const, percent: CHARITY.giftMePercent, giftMeAdds: charityGiftMeAdds(lines) } } : {}),
    ...(perks.length ? { adventPerks: perks } : {}),
    ...(adventClaim ? { adventClaim } : {}),
  };
}

/** What a qualifying Advent day gives besides money off. A "Box Caritabil" order gets only the
 *  voucher for later (no gift, no free delivery). Free delivery only in ADVENT.freeDeliveryZones. */
function adventPerksOf(day: AdventDay, name: string, input: QuoteInput, ctx: AdventCtx): AdventPerk[] {
  const out: AdventPerk[] = [];
  const base = { date: day.date, name };
  if (day.voucher) out.push({ ...base, kind: "voucher", ...day.voucher });
  if (input.charity) return out;
  if (day.gift) out.push({ ...base, kind: "gift", text: day.gift.text, fields: [...(day.gift.fields ?? [])] });
  if (day.freeDelivery && ADVENT.freeDeliveryZones.includes(input.zone)) {
    out.push({ ...base, kind: "free_delivery", secondAddress: day.freeDelivery.secondAddress === true });
  }
  if (day.deliveryDate) out.push({ ...base, kind: "delivery_date", deliveryDate: day.deliveryDate });
  if (day.discount?.type === "referral_pair") out.push({ ...base, kind: "pair", percent: day.discount.percent, confirmed: ctx.pairConfirmed });
  return out;
}

/** VOUCHER: −percent on its boxes, only for orders placed between validFrom and validUntil and, when
 *  it says so, delivered between deliveryFrom and deliveryUntil (Chișinău dates). */
export function voucherDiscount(v: VoucherTerms, lines: Line[], today: string, deliveryDate?: string): number {
  if (today < v.validFrom || today > v.validUntil) return 0;
  if (v.deliveryFrom || v.deliveryUntil) {
    if (!deliveryDate) return 0;
    if ((v.deliveryFrom && deliveryDate < v.deliveryFrom) || (v.deliveryUntil && deliveryDate > v.deliveryUntil)) return 0;
  }
  return percentOn(lines.filter((l) => v.boxIds.includes(l.boxId)), v.percent);
}

/** delivery_date_fixed: the only delivery date for these items at this moment, if a running Advent
 *  day fixes one (orders with that day's boxes). */
export function adventFixedDeliveryDate(items: { boxId: string }[], now = new Date()): string | undefined {
  const lines = items.map((i) => ({ boxId: String(i.boxId).trim().toUpperCase(), unitPrice: getBox(i.boxId)?.price ?? 0, quantity: 1 }));
  return activeAdventDays(now).find((d) => d.deliveryDate && adventQualifies(d, lines, { newCustomer: false, pairConfirmed: false }))?.deliveryDate;
}

/** "Box Caritabil": GiftMe's own +10%, on the boxes' list price (offers don't lower it). */
export function charityGiftMeAdds(lines: { unitPrice: number; quantity: number }[]): number {
  return lines.reduce((s, l) => s + Math.round((l.unitPrice * l.quantity * CHARITY.giftMePercent) / 100), 0);
}

/** One advent day as the site and the agents show it, priced here so every page, agent document
 *  and the chat assistant show exactly what the cart charges. */
export type AdventOffer = {
  date: string;
  /** "ADVENT 7.12" */
  name: string;
  title: Text;
  types: AdventType[];
  /** When it runs, Chișinău time "YYYY-MM-DDTHH:MM" (from included, until excluded). */
  from: string;
  until: string;
  /** The day's boxes with the price of one box that day (null when the price doesn't change for one
   *  box alone, e.g. "second box −40%"). Empty for "any box" and Instagram days. */
  boxes: { id: BoxId; name: string; slug: string; price: number; offerPrice: number | null }[];
  /** True when the day is about any box ("la orice comandă"). */
  anyBox: boolean;
  /** Short text for stickers: "−20%", "499 MDL", "livrare gratuită". */
  sticker: Text;
  /** What the customer gets and the conditions, one sentence each. */
  details: Text[];
  instagramOnly: boolean;
};

/** Price of ONE box on this day, when the day changes it on its own (percent, new customer, fixed price). */
function oneBoxPrice(day: AdventDay, price: number): number | null {
  const d = day.discount;
  if (!d || day.minBoxes || day.requiresOtherBox || day.requiresBox) return null;
  if (d.type === "percent" || d.type === "new_customer") return price - adventDiscount(price, 1, d.percent);
  if (d.type === "fixed_price") return Math.min(price, d.price);
  return null;
}

/** The whole advent schedule. Days after RULES.offersValidUntil never apply. */
export function adventSchedule(): AdventOffer[] {
  return ADVENT.days.flatMap((d) => {
    if (!adventDayOn(d.date) || d.date > RULES.offersValidUntil) return [];
    const w = adventWindow(d);
    const ids = d.boxIds === "all" ? [] : d.boxIds;
    const boxes = ids.flatMap((id) => {
      const box = getBox(id);
      if (!box || box.custom) return [];
      return [{ id: box.id, name: box.name, slug: box.slug, price: box.price, offerPrice: oneBoxPrice(d, box.price) }];
    });
    return [
      {
        date: d.date,
        name: adventOfferName(d.date),
        title: d.title,
        types: adventTypes(d),
        from: w.from,
        until: w.until,
        boxes,
        anyBox: d.boxIds === "all",
        sticker: adventSticker(d),
        details: adventDetails(d),
        instagramOnly: d.instagramOnly === true,
      },
    ];
  });
}

/** The schedule entries running at this Chișinău moment ("YYYY-MM-DDTHH:MM"). */
export const adventOffersAt = (schedule: AdventOffer[], at: string) => schedule.filter((o) => o.from <= at && at < o.until);
