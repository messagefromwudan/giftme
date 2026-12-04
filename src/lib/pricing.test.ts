import { describe, expect, it } from "vitest";
import { adventSchedule, deliveryFor, quote, QuoteError } from "./pricing";

const now = new Date("2026-11-02T10:00:00+02:00");
const q = (items: [string, number][], extra: Partial<Parameters<typeof quote>[0]> = {}) =>
  quote({ items: items.map(([boxId, quantity]) => ({ boxId, quantity })), zone: "chisinau", now, ...extra });

describe("quote", () => {
  it("single box in Chișinău below threshold pays 60 MDL delivery", () => {
    const r = q([["GM-01", 1]]);
    expect(r.subtotal).toBe(440);
    expect(r.offer).toBeNull();
    expect(r.delivery).toEqual({ fee: 60, reason: "standard_fee" });
    expect(r.total).toBe(500);
  });

  it("DUO: exactly 2 boxes get −10%", () => {
    const r = q([["GM-01", 1], ["GM-02", 1]]);
    expect(r.subtotal).toBe(1020);
    expect(r.offer).toMatchObject({ id: "DUO", discount: 102 });
    expect(r.discountedSubtotal).toBe(918);
    expect(r.delivery.fee).toBe(0); // over 800 after discount
    expect(r.total).toBe(918);
  });

  it("free-delivery threshold is measured after the discount", () => {
    // 2 × 440 = 880, −10% = 792 → below 800, so delivery is charged.
    const r = q([["GM-01", 2]]);
    expect(r.discountedSubtotal).toBe(792);
    expect(r.delivery.fee).toBe(60);
    expect(r.total).toBe(852);
  });

  it("free delivery in Chișinău is strictly over 800 MDL: 799 and 800 pay, 801 is free", () => {
    expect(deliveryFor("chisinau", 799)).toEqual({ fee: 60, reason: "standard_fee" });
    expect(deliveryFor("chisinau", 800)).toEqual({ fee: 60, reason: "standard_fee" });
    expect(deliveryFor("chisinau", 801)).toEqual({ fee: 0, reason: "free_over_threshold_chisinau" });
    // Never free outside Chișinău.
    expect(deliveryFor("moldova", 801)).toEqual({ fee: 60, reason: "standard_fee" });
  });

  it("whole quotes at the boundary: 801 MDL free, exactly 800 MDL pays delivery", () => {
    // DUO: 440 + 450 = 890, −89 = 801 → free.
    const over = q([["GM-01", 1], ["GM-05", 1]]);
    expect(over.discountedSubtotal).toBe(801);
    expect(over.delivery.fee).toBe(0);
    expect(over.total).toBe(801);
    // After the offers end: 440 + 360 = 800 exactly, no discount → 60 MDL delivery.
    const exact = q([["GM-01", 1], ["GM-09", 1]], { now: new Date("2027-06-01T10:00:00+03:00") });
    expect(exact.discountedSubtotal).toBe(800);
    expect(exact.delivery).toEqual({ fee: 60, reason: "standard_fee" });
    expect(exact.total).toBe(860);
  });

  it("TRIO covers 3–9 boxes, ECHIPĂ from 10", () => {
    expect(q([["GM-03", 3]]).offer?.id).toBe("TRIO");
    expect(q([["GM-03", 9]]).offer?.id).toBe("TRIO");
    const team = q([["GM-03", 10]]);
    expect(team.offer).toMatchObject({ id: "ECHIPA", discount: 1000 });
    expect(team.total).toBe(4000);
  });

  it("offers never stack: the best single offer wins", () => {
    // 3 boxes: TRIO 15% vs PASS-IT-ON 15% → tie keeps TRIO and does not burn the code.
    const tie = q([["GM-01", 3]], { code: { type: "PASS_IT_ON", code: "X" } });
    expect(tie.offer?.id).toBe("TRIO");
    expect(tie.offerSource).toBe("quantity");
    // 1 box: PASS-IT-ON 15% (68) beats nothing.
    const one = q([["GM-05", 1]], { code: { type: "PASS_IT_ON", code: "X" } });
    expect(one.offer).toMatchObject({ id: "PASS_IT_ON", discount: 68 });
    expect(one.offerSource).toBe("code");
    // 2 cheap boxes: DUO 10% of 880 = 88 beats REFERRAL 50.
    const duo = q([["GM-01", 2]], { code: { type: "REFERRAL", code: "X" } });
    expect(duo.offer?.id).toBe("DUO");
    // 1 box: REFERRAL 50 applies.
    expect(q([["GM-01", 1]], { code: { type: "REFERRAL", code: "X" } }).offer).toMatchObject({
      id: "REFERRAL",
      discount: 50,
    });
  });

  it("referral credit is one more non-stacking candidate", () => {
    const r = q([["GM-01", 1]], { referralCredit: true });
    expect(r.offer).toMatchObject({ id: "REFERRAL", discount: 50 });
    expect(r.offerSource).toBe("credit");
    // With 3 boxes TRIO wins and the credit stays unused.
    expect(q([["GM-01", 3]], { referralCredit: true }).offerSource).toBe("quantity");
  });

  it("GM-09 quantity offers discount only the 360 MDL fee", () => {
    const r = q([["GM-09", 2]]);
    expect(r.offer).toMatchObject({ id: "DUO", discount: 72 });
    expect(r.customGiftPending).toBe(true);
  });

  it("outside Chișinău: 60 MDL, never free", () => {
    const r = q([["GM-02", 5]], { zone: "moldova" });
    expect(r.discountedSubtotal).toBeGreaterThan(800);
    expect(r.delivery.fee).toBe(60);
  });

  it("GM-09: fee only, delivery included in Chișinău, gift pending, Chișinău only", () => {
    const r = q([["GM-09", 1]]);
    expect(r.subtotal).toBe(360);
    expect(r.delivery).toEqual({ fee: 0, reason: "included_in_custom_box" });
    expect(r.customGiftPending).toBe(true);
    expect(r.lines[0].giftQuotedSeparately).toBe(true);
    expect(() => q([["GM-09", 1]], { zone: "moldova" })).toThrow(QuoteError);
  });

  it("offers expire after 28 May 2027 (Chișinău time)", () => {
    const lastDay = new Date("2027-05-28T23:30:00+03:00");
    const after = new Date("2027-05-29T00:10:00+03:00");
    expect(q([["GM-01", 2]], { now: lastDay }).offer?.id).toBe("DUO");
    expect(q([["GM-01", 2]], { now: after }).offer).toBeNull();
  });

  it("merges duplicate lines and accepts lowercase ids", () => {
    const r = q([["gm-01", 1], ["GM-01", 1]]);
    expect(r.lines).toHaveLength(1);
    expect(r.boxCount).toBe(2);
  });

  it.each([
    [[], "EMPTY_ORDER"],
    [[["GM-99", 1]], "UNKNOWN_BOX"],
    [[["GM-01", 0]], "INVALID_QUANTITY"],
    [[["GM-01", 1.5]], "INVALID_QUANTITY"],
    [[["GM-01", 101]], "TOO_MANY_BOXES"],
  ] as [[string, number][], string][])("rejects %j with %s", (items, code) => {
    try {
      q(items);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(QuoteError);
      expect((e as QuoteError).code).toBe(code);
    }
  });
});

describe("ADVENT 1–4 December: one box a day, only that day (Chișinău date)", () => {
  // Noon in Chișinău (UTC+2 in December).
  const day = (d: number) => new Date(`2026-12-${String(d).padStart(2, "0")}T12:00:00+02:00`);
  const at = (when: Date, items: [string, number][], extra: Partial<Parameters<typeof quote>[0]> = {}) =>
    q(items, { now: when, ...extra });

  it("1 December: BOX SPECIAL −20% → 440 MDL", () => {
    const r = at(day(1), [["GM-08", 1]]);
    expect(r.subtotal).toBe(550);
    expect(r.offer).toEqual({ id: "ADVENT", name: "ADVENT 1.12", discount: 110 });
    expect(r.offerSource).toBe("advent");
    expect(r.discountedSubtotal).toBe(440);
    expect(r.total).toBe(500); // + 60 MDL delivery
  });

  it("2 December: BOX ROMANCE −15% → 493 MDL, and 2 × Romance = −174", () => {
    const one = at(day(2), [["GM-02", 1]]);
    expect(one.offer).toEqual({ id: "ADVENT", name: "ADVENT 2.12", discount: 87 });
    expect(one.discountedSubtotal).toBe(493);
    // 2 × 580 = 1160: ADVENT −174 beats DUO −116; 986 is over 800, so delivery is free.
    const two = at(day(2), [["GM-02", 2]]);
    expect(two.offer).toEqual({ id: "ADVENT", name: "ADVENT 2.12", discount: 174 });
    expect(two.discountedSubtotal).toBe(986);
    expect(two.delivery.fee).toBe(0);
  });

  it("switches at Chișinău midnight, not UTC midnight", () => {
    // 1 Dec 21:30 UTC = 23:30 in Chișinău: still day 1.
    const before = at(new Date("2026-12-01T21:30:00Z"), [["GM-08", 1], ["GM-02", 1]]);
    expect(before.offer?.name).not.toBe("ADVENT 2.12");
    expect(at(new Date("2026-12-01T21:30:00Z"), [["GM-08", 1]]).offer?.name).toBe("ADVENT 1.12");
    expect(at(new Date("2026-12-01T21:30:00Z"), [["GM-02", 1]]).offer).toBeNull();
    // 1 Dec 22:30 UTC = 00:30 on 2 Dec in Chișinău: day 2.
    expect(at(new Date("2026-12-01T22:30:00Z"), [["GM-08", 1]]).offer).toBeNull();
    expect(at(new Date("2026-12-01T22:30:00Z"), [["GM-02", 1]]).offer?.name).toBe("ADVENT 2.12");
  });

  it("is gone the next day, and other boxes never get it", () => {
    expect(at(day(3), [["GM-02", 1]]).offer).toBeNull();
    expect(at(day(2), [["GM-08", 1]]).offer).toBeNull();
    for (const id of ["GM-01", "GM-03", "GM-04", "GM-05", "GM-06", "GM-07", "GM-09"]) {
      expect(at(day(2), [[id, 1]]).offer, id).toBeNull();
    }
  });

  it("discounts only the advent box's lines in a mixed order", () => {
    // GM-02 + 2 × GM-09 = 580 + 720 = 1300 → TRIO −195 beats ADVENT −87.
    expect(at(day(2), [["GM-02", 1], ["GM-09", 2]]).offer?.id).toBe("TRIO");
    // 2 × GM-02 + GM-05 = 1610 → TRIO −242 beats ADVENT −174 (never both).
    const r = at(day(2), [["GM-02", 2], ["GM-05", 1]]);
    expect(r.offer).toMatchObject({ id: "TRIO", discount: 242 });
  });

  it("never stacks: DUO wins when it saves more (Romance + Friends)", () => {
    // 580 + 440 = 1020: DUO −102 vs ADVENT −87 → DUO.
    const r = at(day(2), [["GM-02", 1], ["GM-01", 1]]);
    expect(r.offer).toEqual({ id: "DUO", name: "DUO", discount: 102 });
    expect(r.offerSource).toBe("quantity");
    expect(r.discountedSubtotal).toBe(918);
  });

  it("a tie keeps the PASS-IT-ON code unused", () => {
    // 1 × Romance: ADVENT 15% = 87 and PASS-IT-ON 15% = 87 → ADVENT, the code is not consumed.
    const r = at(day(2), [["GM-02", 1]], { code: { type: "PASS_IT_ON", code: "X" } });
    expect(r.offer).toMatchObject({ id: "ADVENT", discount: 87 });
    expect(r.offerSource).toBe("advent");
    // A REFER A FRIEND credit (−50) loses to ADVENT (−87) and stays unused too.
    expect(at(day(2), [["GM-02", 1]], { referralCredit: true }).offerSource).toBe("advent");
  });

  it("respects RULES.offersValidUntil and the free-delivery rule (after the discount)", () => {
    // 1 × BOX SPECIAL at 440 MDL pays delivery; the threshold is measured after the discount.
    expect(at(day(1), [["GM-08", 1]]).delivery).toEqual({ fee: 60, reason: "standard_fee" });
    // Outside Chișinău: still 60 MDL.
    expect(at(day(1), [["GM-08", 2]], { zone: "moldova" }).delivery.fee).toBe(60);
  });

  it("adventSchedule() publishes the same one-box prices the cart charges", () => {
    const s = adventSchedule();
    expect(s[0]).toMatchObject({
      date: "2026-12-01",
      name: "ADVENT 1.12",
      types: ["percent"],
      from: "2026-12-01T00:00",
      until: "2026-12-02T00:00",
      boxes: [{ id: "GM-08", name: "BOX SPECIAL", slug: "gm-08", price: 550, offerPrice: 440 }],
      anyBox: false,
    });
    expect(s.find((d) => d.date === "2026-12-10")).toMatchObject({ from: "2026-12-10T18:00", until: "2026-12-10T21:00" });
    expect(s.find((d) => d.date === "2026-12-21")).toMatchObject({ from: "2026-12-21T00:00", until: "2026-12-22T12:00" });
    let checked = 0;
    for (const d of s) {
      for (const b of d.boxes) {
        if (b.offerPrice === null) continue;
        const r = q([[b.id, 1]], { now: new Date(`${d.from}:00+02:00`), advent: { newCustomer: true } });
        expect(r.discountedSubtotal, `${d.date} ${b.id}`).toBe(b.offerPrice);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(15);
  });
});
