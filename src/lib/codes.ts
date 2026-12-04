import "server-only";
import { randomInt } from "node:crypto";
import { adventDayOn, chisinauDate, phoneKey } from "./catalog";
import { adventCodeKey, db } from "./db";
import type { QuoteCode, VoucherTerms } from "./pricing";

// Discount codes. REFERRAL: one personal code per customer, usable by any NEW customer once
// (on their first order, never by the owner). PASS_IT_ON: single use, 30 days from reveal.

export type CodeType = "REFERRAL" | "PASS_IT_ON" | "ADVENT" | "VOUCHER";

export type CodeRecord = {
  code: string;
  type: CodeType;
  createdAt: string;
  /** REFERRAL: the customer who shares it. */
  ownerEmail?: string;
  /** PASS_IT_ON: ISO date after which the code is invalid. */
  expiresAt?: string;
  /** PASS_IT_ON: the message/order it was revealed from. VOUCHER: the order that earned it. */
  sourceOrderId?: string;
  /** ADVENT and VOUCHER codes: the record in advent_codes. */
  advent?: AdventCodeRecord;
};

/** Advent codes (table advent_codes). "promo": made in the admin for a promo_code day, works only
 *  on that day, maxUses times (null = no limit). "voucher": issued after an issue_voucher order,
 *  single use, for a later period. */
export type AdventCodeRecord = {
  code: string;
  kind: "promo" | "voucher";
  createdAt: string;
  /** promo: the Advent date it belongs to; voucher: the Advent date that issued it. */
  day?: string;
  maxUses: number | null;
  voucher?: VoucherTerms;
  sourceOrderId?: string;
  /** Admin note, e.g. who the code was sent to. */
  note?: string;
};

export type CodeRejection =
  | "not_found"
  | "expired"
  | "used"
  | "own_code"
  | "not_first_order"
  /** Advent promo code used on another day. */
  | "not_today"
  /** Advent promo code: every use is taken. */
  | "used_up"
  /** Voucher: its period hasn't started. */
  | "not_yet";

export type CodeCheck = { ok: true; record: CodeRecord } | { ok: false; reason: CodeRejection };

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const randomPart = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export const normalizeCode = (c: string) => c.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 32);
export const normalizeEmail = (e: string) => e.trim().toLowerCase();

export async function getCode(code: string) {
  return db().getCode(normalizeCode(code));
}

/** The customer's personal REFER A FRIEND code, created on their first confirmed order. */
export async function ensureReferralCode(email: string): Promise<string> {
  const owner = normalizeEmail(email);
  const existing = await db().referralCodeOf(owner);
  if (existing) return existing;
  for (let i = 0; i < 10; i++) {
    const code = `PRIETEN-${randomPart(6)}`;
    const r = await db().insertCode({ code, type: "REFERRAL", ownerEmail: owner, createdAt: new Date().toISOString() });
    if (r === "ok") return code;
    // A concurrent request created this customer's code first: use that one.
    if (r === "owner_has_code") return (await db().referralCodeOf(owner))!;
  }
  throw new Error("Could not allocate a unique referral code");
}

export async function createPassItOnCode(sourceOrderId: string, days = 30, now = new Date()): Promise<CodeRecord> {
  for (let i = 0; i < 10; i++) {
    const rec: CodeRecord = {
      code: `PASS-${randomPart(6)}`,
      type: "PASS_IT_ON",
      sourceOrderId,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + days * 86_400_000).toISOString(),
    };
    if ((await db().insertCode(rec)) === "ok") return rec;
  }
  throw new Error("Could not allocate a unique PASS-IT-ON code");
}

export async function hasPreviousOrders(email: string, excludeOrderId?: string): Promise<boolean> {
  const ids = await db().orderIdsByEmail(normalizeEmail(email));
  return ids.some((id) => id !== excludeOrderId);
}

/** new_customer: no earlier order with this email nor with this phone (last 8 digits). */
export async function isNewCustomer(email: string, phone: string | undefined, excludeOrderId?: string): Promise<boolean> {
  if (await hasPreviousOrders(email, excludeOrderId)) return false;
  const key = phone ? phoneKey(phone) : "";
  if (key.length < 6) return true;
  return !(await db().orderIdsByPhone(key)).some((id) => id !== excludeOrderId);
}

/** Validate a code for this buyer. Does not consume it. `now` is the moment the order is priced
 *  (an agent order confirmed later keeps the moment it was placed). */
export async function checkCode(
  code: string,
  buyerEmail: string,
  now = new Date(),
  excludeOrderId?: string,
): Promise<CodeCheck> {
  const norm = normalizeCode(code);
  const advent = await db().getAdventCode(norm);
  if (advent) return checkAdventCode(advent, now, excludeOrderId);
  const record = await getCode(code);
  if (!record) return { ok: false, reason: "not_found" };
  if (record.type === "PASS_IT_ON") {
    if (record.expiresAt && new Date(record.expiresAt) < now) return { ok: false, reason: "expired" };
    if (await db().passCodeUsed(record.code)) return { ok: false, reason: "used" };
  } else {
    if (record.ownerEmail === normalizeEmail(buyerEmail)) return { ok: false, reason: "own_code" };
    if (await hasPreviousOrders(buyerEmail, excludeOrderId)) return { ok: false, reason: "not_first_order" };
  }
  return { ok: true, record };
}

async function checkAdventCode(a: AdventCodeRecord, now: Date, excludeOrderId?: string): Promise<CodeCheck> {
  const today = chisinauDate(now);
  const record: CodeRecord = { code: a.code, type: a.kind === "promo" ? "ADVENT" : "VOUCHER", createdAt: a.createdAt, advent: a };
  const uses = await db().adventUseCount(adventCodeKey(a.code));
  // An order checked again when it is confirmed may find its own use already counted (limit 0
  // never takes a place: it only answers whether this order holds one).
  const ownUse = excludeOrderId ? await db().claimAdventUse(adventCodeKey(a.code), excludeOrderId, 0) : false;
  const usedByOthers = uses - (ownUse ? 1 : 0);
  if (a.kind === "promo") {
    if (a.day !== today) return { ok: false, reason: a.day && a.day < today ? "expired" : "not_today" };
    if (a.maxUses !== null && usedByOthers >= a.maxUses) return { ok: false, reason: "used_up" };
    return { ok: true, record };
  }
  if (usedByOthers >= 1) return { ok: false, reason: "used" };
  if (!a.voucher || today > a.voucher.validUntil) return { ok: false, reason: "expired" };
  if (today < a.voucher.validFrom) return { ok: false, reason: "not_yet" };
  return { ok: true, record };
}

/** What quote() needs to price a validated code. */
export function quoteCodeOf(record: CodeRecord): QuoteCode {
  if (record.type === "ADVENT") return { type: "ADVENT", code: record.code, day: record.advent?.day ?? "" };
  if (record.type === "VOUCHER") return { type: "VOUCHER", code: record.code, ...record.advent!.voucher! };
  return { type: record.type, code: record.code };
}

/** Consume a code for an order. PASS_IT_ON claims are atomic; returns false if already used. */
export async function consumeCode(record: CodeRecord, orderId: string): Promise<boolean> {
  if (record.type === "PASS_IT_ON") return db().claimPassCode(record.code, orderId);
  // Advent promo codes: maxUses orders (atomic); vouchers: one order.
  if (record.type === "ADVENT" || record.type === "VOUCHER") {
    const limit = record.type === "VOUCHER" ? 1 : (record.advent?.maxUses ?? null);
    return db().claimAdventUse(adventCodeKey(record.code), orderId, limit);
  }
  // REFERRAL: the referrer earns −50 MDL for their next order.
  if (record.ownerEmail) await db().addCredit(record.ownerEmail);
  await db().addReferralUse(record.code, orderId);
  return true;
}

export async function referralCredits(email: string): Promise<number> {
  return db().credits(normalizeEmail(email));
}

export async function spendReferralCredit(email: string): Promise<boolean> {
  return db().spendCredit(normalizeEmail(email));
}

// ---------- Advent promo codes (made in the admin) and vouchers (issued after an order) ----------

/** Makes `count` promo codes for an Advent promo_code day, or exactly `custom` (one code). Each
 *  code works only on that day, up to maxUses orders (null = no limit). */
export async function createAdventPromoCodes(opts: {
  day: string;
  count: number;
  maxUses: number | null;
  custom?: string;
  note?: string;
}): Promise<{ created: string[]; taken?: string }> {
  const day = adventDayOn(opts.day);
  if (day?.discount?.type !== "promo_code") throw new Error(`${opts.day} is not an Advent promo-code day`);
  const base = { kind: "promo" as const, day: opts.day, maxUses: opts.maxUses, ...(opts.note ? { note: opts.note } : {}) };
  if (opts.custom) {
    const code = normalizeCode(opts.custom);
    if (code.length < 4) throw new Error("The code needs at least 4 letters or digits");
    // Never the same text as a REFER A FRIEND or PASS-IT-ON code.
    if (await getCode(code)) return { created: [], taken: code };
    const ok = await db().insertAdventCode({ ...base, code, createdAt: new Date().toISOString() });
    return ok ? { created: [code] } : { created: [], taken: code };
  }
  const created: string[] = [];
  const prefix = `ADV${Number(opts.day.slice(8, 10))}`;
  for (let tries = 0; created.length < Math.min(Math.max(opts.count, 1), 200) && tries < 1000; tries++) {
    const code = `${prefix}-${randomPart(6)}`;
    if (await db().insertAdventCode({ ...base, code, createdAt: new Date().toISOString() })) created.push(code);
  }
  return { created };
}

/** issue_voucher: the single-use code an Advent order earns (made once per order). */
export async function issueAdventVoucher(day: string, terms: VoucherTerms, orderId: string): Promise<AdventCodeRecord> {
  for (let i = 0; i < 10; i++) {
    const rec: AdventCodeRecord = {
      code: `CADOU${Number(day.slice(8, 10))}-${randomPart(6)}`,
      kind: "voucher",
      createdAt: new Date().toISOString(),
      day,
      maxUses: 1,
      voucher: terms,
      sourceOrderId: orderId,
    };
    if (await db().insertAdventCode(rec)) return rec;
  }
  throw new Error("Could not allocate a unique voucher code");
}
