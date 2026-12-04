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
  adventDayOn,
  adventOfferName,
  charityAllowed,
  chisinauDate,
  editionOpenOn,
  getBox,
  type BoxId,
  type OfferId,
} from "./catalog";

export { chisinauDate };

export type Zone = "chisinau" | "moldova";

export type QuoteInput = {
  items: { boxId: string; quantity: number }[];
  zone: Zone;
  /** A discount code that the caller has ALREADY validated against the database. */
  code?: { type: "PASS_IT_ON" | "REFERRAL"; code: string };
  /** The buyer has an unused REFER A FRIEND credit (−50 MDL) earned by referring someone. */
  referralCredit?: boolean;
  /** "Box Caritabil": GiftMe donates the boxes through CEEF (see CHARITY in catalog.ts). Only while
   *  the campaign runs and only when every box is eligible; otherwise CHARITY_NOT_AVAILABLE. */
  charity?: boolean;
  /** Defaults to now; injectable for tests. */
  now?: Date;
};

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
};

/** "quantity" and "advent" cost nothing; "code" and "credit" are used up when the order is placed. */
export type OfferSource = "quantity" | "advent" | "code" | "credit";

export type DeliveryReason =
  | "free_over_threshold_chisinau"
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
  | "EDITION_CLOSED";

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

function discountFor(id: Exclude<OfferId, "ADVENT">, subtotal: number): number {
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
  // are not used up.
  let offer: Quote["offer"] = null;
  let offerSource: OfferSource | null = null;
  if (offersActive(now)) {
    const candidates: { id: OfferId; name: string; discount: number; source: OfferSource }[] = [];
    const named = (id: Exclude<OfferId, "ADVENT">, source: OfferSource) =>
      candidates.push({ id, name: offerById(id).name, discount: discountFor(id, subtotal), source });
    const q = quantityOffer(boxCount);
    if (q) named(q, "quantity");
    const advent = adventDayOn(today);
    const adventLine = advent && lines.find((l) => l.boxId === advent.boxId);
    if (advent && adventLine) {
      candidates.push({
        id: "ADVENT",
        name: adventOfferName(today),
        discount: adventDiscount(adventLine.unitPrice, adventLine.quantity, advent.percent),
        source: "advent",
      });
    }
    if (input.code) named(input.code.type, "code");
    if (input.referralCredit) named("REFERRAL", "credit");
    for (const c of candidates) {
      if (c.discount > 0 && (!offer || c.discount > offer.discount)) {
        offer = { id: c.id, name: c.name, discount: c.discount };
        offerSource = c.source;
      }
    }
  }

  const discountedSubtotal = subtotal - (offer?.discount ?? 0);

  const delivery: Quote["delivery"] = input.charity
    ? { fee: 0, reason: "charity_donation" }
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
  };
}

/** "Box Caritabil": GiftMe's own +10%, on the boxes' list price (offers don't lower it). */
export function charityGiftMeAdds(lines: { unitPrice: number; quantity: number }[]): number {
  return lines.reduce((s, l) => s + Math.round((l.unitPrice * l.quantity * CHARITY.giftMePercent) / 100), 0);
}

/** One advent day with its prices, computed here so every page, agent document and the chat
 *  assistant show exactly what the cart charges. */
export type AdventOffer = {
  date: string;
  boxId: BoxId;
  boxName: string;
  slug: string;
  percent: number;
  /** "ADVENT 2.12" */
  name: string;
  price: number;
  adventPrice: number;
};

/** The whole advent schedule, priced for one box. Days after RULES.offersValidUntil never apply. */
export function adventSchedule(): AdventOffer[] {
  return ADVENT.days.flatMap((d) => {
    const box = getBox(d.boxId);
    if (!box || box.custom || !adventDayOn(d.date) || d.date > RULES.offersValidUntil) return [];
    return [
      {
        date: d.date,
        boxId: box.id,
        boxName: box.name,
        slug: box.slug,
        percent: d.percent,
        name: adventOfferName(d.date),
        price: box.price,
        adventPrice: box.price - adventDiscount(box.price, 1, d.percent),
      },
    ];
  });
}
