import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADVENT, activeAdventDays, adventDayOn, listedBoxes, orderableBoxes } from "./catalog";
import { adventSchedule, quote, QuoteError, type Quote, type QuoteInput } from "./pricing";
import { MemoryDb, setDb } from "./db";
import { checkCode, createAdventPromoCodes } from "./codes";
import { adventPairs, confirmAdventPair, createOrder, deliveryDateBounds, getOrder, OrderError, type Order } from "./orders";
import { adminNotification, customerConfirmation } from "./emails";

// December Advent calendar 2026, 5–31 December: a different kind of offer each day.
// Chișinău is UTC+2 in December. Offers never stack: the best single one wins; gifts, free
// delivery, vouchers and a fixed delivery date are extras that come with any offer.

const at = (day: number, hm = "12:00", month = "12", year = 2026) =>
  new Date(`${year}-${month}-${String(day).padStart(2, "0")}T${hm}:00+02:00`);

const q = (when: Date, items: [string, number][], extra: Partial<QuoteInput> = {}): Quote =>
  quote({ items: items.map(([boxId, quantity]) => ({ boxId, quantity })), zone: "chisinau", now: when, ...extra });

const perks = (r: Quote) => (r.adventPerks ?? []).map((p) => `${p.kind}@${p.date.slice(8)}`);

describe("percent (19.12, 29.12)", () => {
  it("takes the percent off the day's box only", () => {
    expect(q(at(19), [["GM-08", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 19.12", discount: 105 });
    expect(q(at(29), [["GM-10", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 29.12", discount: 65 });
    expect(q(at(29), [["GM-02", 1]]).offer).toBeNull();
  });
});

describe("nth_item_percent (7.12, 13.12, 20.12)", () => {
  it("7.12: the second featured box, the cheaper one, is −40% (one box per order)", () => {
    expect(q(at(7), [["GM-02", 1]]).offer).toBeNull();
    // 580 + 560: −40% of 560 = 224 beats DUO −114.
    expect(q(at(7), [["GM-02", 1], ["GM-04", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 7.12", discount: 224 });
    expect(q(at(7), [["GM-02", 2]]).offer?.discount).toBe(232);
    // Only one box per order: 4 × GM-02 still gives one −40% (232), but TRIO −348 wins.
    expect(q(at(7), [["GM-02", 4]]).offer).toMatchObject({ id: "TRIO", discount: 348 });
    // A box outside the list doesn't count as the second one.
    expect(q(at(7), [["GM-02", 1], ["GM-01", 1]]).offer?.id).toBe("DUO");
  });

  it("13.12: the third featured box is −50%", () => {
    expect(q(at(13), [["GM-05", 2]]).offer?.id).toBe("DUO");
    // 3 × 450 = 1350: −225 beats TRIO −203.
    expect(q(at(13), [["GM-05", 3]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 13.12", discount: 225 });
  });

  it("20.12: the second box −50% only next to a BOX ROMANCE", () => {
    expect(q(at(20), [["GM-02", 1], ["GM-08", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 20.12", discount: 275 });
    expect(q(at(20), [["GM-08", 2]]).offer?.id).toBe("DUO");
    expect(q(at(20), [["GM-02", 1]]).offer).toBeNull();
  });
});

describe("bundle_percent (22.12, 28.12)", () => {
  it("28.12: two or more BOX 2027 get −15% each", () => {
    expect(q(at(28), [["GM-10", 1]]).offer).toBeNull();
    expect(q(at(28), [["GM-10", 2]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 28.12", discount: 195 });
    expect(q(at(28), [["GM-10", 1], ["GM-02", 1]]).offer?.id).toBe("DUO");
  });

  it("22.12: −10% on 2+ featured boxes ties with DUO (DUO kept), the family card comes anyway", () => {
    const r = q(at(22), [["GM-02", 1], ["GM-04", 1]]);
    expect(r.offer).toEqual({ id: "DUO", name: "DUO", discount: 114 });
    expect(perks(r)).toEqual(["gift@22"]);
    expect(perks(q(at(22), [["GM-02", 1]]))).toEqual([]);
  });
});

describe("free_delivery (5.12, 17.12)", () => {
  it("5.12: free delivery in Chișinău with a featured box; Moldova still pays", () => {
    const r = q(at(5), [["GM-02", 1]]);
    expect(r.offer).toBeNull();
    expect(r.delivery).toEqual({ fee: 0, reason: "advent_free_delivery" });
    expect(r.total).toBe(580);
    expect(q(at(5), [["GM-02", 1]], { zone: "moldova" }).delivery).toEqual({ fee: 60, reason: "standard_fee" });
    expect(q(at(5), [["GM-01", 1]]).delivery.fee).toBe(60);
  });

  it("17.12: from 2 featured boxes, free delivery and a free second address; combines with DUO", () => {
    expect(q(at(17), [["GM-05", 1]]).delivery.fee).toBe(60);
    // GM-01 isn't featured: only one featured box, no Advent extra (delivery is free here only
    // because 890 − DUO 89 = 801 is over the usual 800 MDL threshold).
    const r = q(at(17), [["GM-05", 1], ["GM-01", 1]]);
    expect(r.adventPerks).toBeUndefined();
    expect(r.delivery.reason).toBe("free_over_threshold_chisinau");
    const two = q(at(17), [["GM-05", 2]]);
    expect(two.offer?.id).toBe("DUO");
    expect(two.delivery).toEqual({ fee: 0, reason: "advent_free_delivery" });
    expect(two.adventPerks).toContainEqual(expect.objectContaining({ kind: "free_delivery", secondAddress: true }));
  });
});

describe("fixed_price (26.12)", () => {
  it("every listed box costs 499 MDL; BOX BEAUTY (not listed) keeps its price", () => {
    expect(q(at(26), [["GM-02", 1]]).discountedSubtotal).toBe(499);
    expect(q(at(26), [["GM-10", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 26.12", discount: 151 });
    expect(q(at(26), [["GM-05", 1]]).offer).toBeNull();
    // 580 + 650 → 998: −232 beats DUO −123, and 998 is over 800 so delivery is free.
    const r = q(at(26), [["GM-02", 1], ["GM-10", 1]]);
    expect(r.offer?.discount).toBe(232);
    expect(r.delivery.reason).toBe("free_over_threshold_chisinau");
  });
});

describe("gift_note (6.12, 11.12, 18.12, 21.12)", () => {
  it("adds the gift without changing the price", () => {
    const r = q(at(6), [["GM-02", 1]]);
    expect(r.offer).toBeNull();
    expect(r.total).toBe(640);
    expect(r.adventPerks).toEqual([
      expect.objectContaining({ kind: "gift", date: "2026-12-06", fields: ["childName"], text: expect.objectContaining({ ro: expect.stringContaining("Moș Nicolae") }) }),
    ]);
    expect(perks(q(at(11), [["GM-05", 1]]))).toEqual(["gift@11"]);
    expect(perks(q(at(11), [["GM-02", 1]]))).toEqual([]);
    expect(perks(q(at(18), [["GM-01", 1]]))).toEqual(["gift@18"]); // any box
  });

  it("21.12 runs until 22.12 at 12:00, so on the morning of the 22nd both days' gifts can apply", () => {
    expect(perks(q(at(21, "00:00"), [["GM-06", 1]]))).toEqual(["gift@21"]);
    expect(perks(q(at(22, "11:59"), [["GM-06", 1], ["GM-02", 1]]))).toEqual(["gift@21", "gift@22"]);
    expect(perks(q(at(22, "12:00"), [["GM-06", 1], ["GM-02", 1]]))).toEqual(["gift@22"]);
    expect(perks(q(at(20, "23:59"), [["GM-06", 1]]))).toEqual([]);
  });
});

describe("time_window (10.12, 18:00–21:00)", () => {
  it("BOX ROMANCE −20% only from 18:00 to 20:59, Chișinău time", () => {
    expect(q(at(10, "17:59"), [["GM-02", 1]]).offer).toBeNull();
    expect(q(at(10, "18:00"), [["GM-02", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 10.12", discount: 116 });
    expect(q(at(10, "20:59"), [["GM-02", 1]]).offer?.discount).toBe(116);
    expect(q(at(10, "21:00"), [["GM-02", 1]]).offer).toBeNull();
    // 16:00 UTC is 18:00 in Chișinău.
    expect(q(new Date("2026-12-10T16:00:00Z"), [["GM-02", 1]]).offer?.discount).toBe(116);
  });
});

describe("new_customer (27.12)", () => {
  it("−10% and free delivery only on a first order", () => {
    const first = q(at(27), [["GM-02", 1]], { advent: { newCustomer: true } });
    expect(first.offer).toEqual({ id: "ADVENT", name: "ADVENT 27.12", discount: 58 });
    expect(first.delivery.reason).toBe("advent_free_delivery");
    const again = q(at(27), [["GM-02", 1]], { advent: { newCustomer: false } });
    expect(again.offer).toBeNull();
    expect(again.delivery.fee).toBe(60);
  });
});

describe("delivery_date_fixed (30.12)", () => {
  it("BOX ROMANCE −10%, delivered only on 6 January 2027", () => {
    expect(q(at(30), [["GM-02", 1]]).offer?.discount).toBe(58);
    expect(deliveryDateBounds(at(30), [{ boxId: "GM-02" }])).toMatchObject({ min: "2027-01-06", max: "2027-01-06", fixed: true });
    expect(deliveryDateBounds(at(30), [{ boxId: "GM-01" }])).not.toHaveProperty("fixed");
    expect(deliveryDateBounds(at(29), [{ boxId: "GM-02" }])).not.toHaveProperty("fixed");
  });
});

describe("mystery_box (12.12)", () => {
  it("GM-11 Cutia mister, 449 MDL, exists only on 12 December", () => {
    expect(q(at(12), [["GM-11", 1]]).subtotal).toBe(449);
    for (const d of [11, 13]) {
      expect(() => q(at(d), [["GM-11", 1]])).toThrow(QuoteError);
      try {
        q(at(d), [["GM-11", 1]]);
      } catch (e) {
        expect((e as QuoteError).code).toBe("NOT_ON_SALE");
      }
    }
    expect(orderableBoxes(at(12)).map((b) => b.id)).toContain("GM-11");
    expect(orderableBoxes(at(11)).map((b) => b.id)).not.toContain("GM-11");
    expect(listedBoxes(at(13)).map((b) => b.id)).not.toContain("GM-11");
  });
});

describe("no stacking and nothing outside the list", () => {
  it("one offer only: the biggest wins (TRIO over fixed price, DUO over a smaller Advent discount)", () => {
    // 580 + 560 + 570 = 1710: TRIO −257 vs 499-each −213.
    const r = q(at(26), [["GM-02", 1], ["GM-04", 1], ["GM-06", 1]]);
    expect(r.offer).toEqual({ id: "TRIO", name: "TRIO", discount: 257 });
    expect(r.discountedSubtotal).toBe(1453);
    // A PASS-IT-ON code (15%) loses to 13.12's −225 and is not used up.
    const c = q(at(13), [["GM-05", 3]], { code: { type: "PASS_IT_ON", code: "X" } });
    expect(c.offerSource).toBe("advent");
  });

  it("a box outside the day's list gets no offer and no extra, on every day that names its boxes", () => {
    for (const d of ADVENT.days) {
      if (d.boxIds === "all" || d.date < "2026-12-05") continue;
      const day = Number(d.date.slice(8));
      const r = q(at(day, d.window ? d.window.from.slice(11) : "12:00"), [["GM-01", 1]], { advent: { newCustomer: true, pairConfirmed: true } });
      expect(r.offer, d.date).toBeNull();
      expect(r.adventPerks, d.date).toBeUndefined();
    }
  });

  it("24.12 (Instagram day) has no offer on the site", () => {
    expect(activeAdventDays(at(24)).map((d) => d.date)).toEqual(["2026-12-24"]);
    const r = q(at(24), [["GM-02", 1]]);
    expect(r.offer).toBeNull();
    expect(r.adventPerks).toBeUndefined();
    expect(adventSchedule().find((d) => d.date === "2026-12-24")).toMatchObject({ instagramOnly: true, boxes: [] });
  });

  it("25.12: BOX 2027 −20% only next to another box", () => {
    expect(q(at(25), [["GM-10", 1]]).offer).toBeNull();
    expect(q(at(25), [["GM-10", 1], ["GM-01", 1]]).offer).toEqual({ id: "ADVENT", name: "ADVENT 25.12", discount: 130 });
    expect(q(at(25), [["GM-10", 2]]).offer?.id).toBe("DUO");
  });
});

// ---------- With orders and the database ----------

let n = 0;
const email = () => `advent.${Date.now().toString(36)}.${++n}@test.giftme.invalid`;

function input(when: Date, over: Record<string, unknown> = {}) {
  const items = (over.items as { boxId: string }[] | undefined) ?? [{ boxId: "GM-02", quantity: 1 }];
  return {
    lang: "ro",
    items,
    buyer: { name: "Ana Test", email: email(), phone: `06${String(1000000 + n).slice(-7)}` },
    recipient: { name: "Ion" },
    delivery: { zone: "chisinau", address: "str. Exemplu 1", date: deliveryDateBounds(when, items).min },
    payment: "cash",
    acceptTerms: true,
    ...over,
  };
}

describe("Advent orders", () => {
  let when: Date;
  const setNow = (d: Date) => {
    when = d;
    vi.setSystemTime(d);
  };
  const web = (over: Record<string, unknown> = {}) => createOrder(input(when, over), { source: "web", now: when }).then((r) => r.order);

  beforeEach(() => {
    setDb(new MemoryDb());
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    setDb(undefined);
  });

  it("first_orders (14.12): 8 orders at once, exactly the first 5 get −25%", async () => {
    setNow(at(14));
    const orders = await Promise.all(Array.from({ length: 8 }, () => web()));
    const lucky = orders.filter((o) => o.quote.offer?.id === "ADVENT");
    expect(lucky).toHaveLength(5);
    for (const o of lucky) expect(o.quote.offer).toEqual({ id: "ADVENT", name: "ADVENT 14.12", discount: 145 });
    for (const o of orders.filter((o) => !lucky.includes(o))) {
      expect(o.quote.offer).toBeNull();
      expect(o.quote.total).toBe(640);
    }
    // The 9th, later on, sees the offer is gone.
    expect((await web()).quote.offer).toBeNull();
  });

  it("promo_code (9.12): a code with 10 uses works for exactly 10 of 12 orders placed at once", async () => {
    setNow(at(9));
    const { created } = await createAdventPromoCodes({ day: "2026-12-09", count: 1, maxUses: 10 });
    expect(created[0]).toMatch(/^ADV9-[A-Z0-9]{6}$/);
    const orders = await Promise.all(Array.from({ length: 12 }, () => web({ code: created[0].toLowerCase() })));
    const used = orders.filter((o) => o.code?.applied);
    expect(used).toHaveLength(10);
    for (const o of used) expect(o.quote.offer).toEqual({ id: "ADVENT", name: "ADVENT 9.12", discount: 116 });
    for (const o of orders.filter((o) => !o.code?.applied)) {
      expect(o.quote.offer).toBeNull();
      expect(o.code?.rejected).toBe("used");
    }
    expect(await checkCode(created[0], "x@test.giftme.invalid", at(9))).toEqual({ ok: false, reason: "used_up" });
    // A box the code isn't for: the code doesn't apply and the customer is told why.
    const other = await web({ code: created[0], items: [{ boxId: "GM-05", quantity: 1 }] });
    expect(other.code).toMatchObject({ applied: false });
  });

  it("promo_code works only on its day; 15.12 codes have no use limit", async () => {
    setNow(at(9));
    const { created } = await createAdventPromoCodes({ day: "2026-12-15", count: 2, maxUses: null });
    expect(await checkCode(created[0], "", at(9))).toEqual({ ok: false, reason: "not_today" });
    expect(await checkCode(created[0], "", at(16))).toEqual({ ok: false, reason: "expired" });
    setNow(at(15));
    const orders = await Promise.all(Array.from({ length: 4 }, () => web({ code: created[0] })));
    for (const o of orders) expect(o.quote.offer).toEqual({ id: "ADVENT", name: "ADVENT 15.12", discount: 87 });
    // A made-up code: not found.
    expect(await checkCode("ADV15-NOTREAL", "", at(15))).toEqual({ ok: false, reason: "not_found" });
    // A day without promo codes refuses to make them.
    await expect(createAdventPromoCodes({ day: "2026-12-14", count: 1, maxUses: 1 })).rejects.toThrow();
  });

  it("new_customer (27.12): by email, and by phone written another way", async () => {
    setNow(at(27));
    const first = await web({ buyer: { name: "Ana", email: "ana27@test.giftme.invalid", phone: "068 951 000" } });
    expect(first.quote.offer?.discount).toBe(58);
    expect(first.quote.delivery.fee).toBe(0);
    const sameEmail = await web({ buyer: { name: "Ana", email: "ana27@test.giftme.invalid", phone: "069 111 222" } });
    expect(sameEmail.quote.offer).toBeNull();
    const samePhone = await web({ buyer: { name: "Ana", email: "ana27.b@test.giftme.invalid", phone: "+373 68 951 000" } });
    expect(samePhone.quote.offer).toBeNull();
    expect(samePhone.quote.delivery.fee).toBe(60);
  });

  it("issue_voucher (23.12): the order earns a single-use −15% code for January", async () => {
    setNow(at(23));
    const o = await web();
    const code = o.advent?.voucher?.code;
    expect(code).toMatch(/^CADOU23-[A-Z0-9]{6}$/);
    expect(o.advent?.voucher).toMatchObject({ percent: 15, validFrom: "2027-01-01", validUntil: "2027-01-31" });
    expect(customerConfirmation(o).html).toContain(code!);
    expect((await web({ items: [{ boxId: "GM-01", quantity: 1 }] })).advent?.voucher).toBeUndefined();

    expect(await checkCode(code!, "", at(28))).toEqual({ ok: false, reason: "not_yet" });
    expect(await checkCode(code!, "", at(1, "12:00", "02", 2027))).toEqual({ ok: false, reason: "expired" });
    setNow(at(10, "12:00", "01", 2027));
    const used = await web({ code, items: [{ boxId: "GM-04", quantity: 1 }] });
    expect(used.quote.offer).toEqual({ id: "VOUCHER", name: `VOUCHER ${code}`, discount: 84 });
    expect(used.code?.applied).toBe(true);
    const again = await web({ code, items: [{ boxId: "GM-04", quantity: 1 }] });
    expect(again.quote.offer).toBeNull();
    expect(again.code).toMatchObject({ applied: false, rejected: "used" });
  });

  it("issue_voucher (31.12): any order earns −20% on BOX ROMANCE, for deliveries 10–14 February", async () => {
    setNow(at(31));
    const o = await web({ items: [{ boxId: "GM-01", quantity: 1 }] });
    const code = o.advent!.voucher!.code;
    setNow(at(5, "12:00", "02", 2027));
    const wrongDate = await web({ code, delivery: { zone: "chisinau", address: "str. Exemplu 1", date: "2027-02-09" } });
    expect(wrongDate.quote.offer).toBeNull();
    expect(wrongDate.code).toMatchObject({ applied: false, rejected: "delivery_dates" });
    const ok = await web({ code, delivery: { zone: "chisinau", address: "str. Exemplu 1", date: "2027-02-12" } });
    expect(ok.quote.offer).toMatchObject({ id: "VOUCHER", discount: 116 });
  });

  it("delivery_date_fixed (30.12): only 6 January is accepted for BOX ROMANCE", async () => {
    setNow(at(30));
    const ok = await web();
    expect(ok.delivery.date).toBe("2027-01-06");
    expect(ok.quote.adventPerks).toContainEqual(expect.objectContaining({ kind: "delivery_date", deliveryDate: "2027-01-06" }));
    await expect(web({ delivery: { zone: "chisinau", address: "str. Exemplu 1", date: "2027-01-07" } })).rejects.toMatchObject({ code: "INVALID_DATE" });
  });

  it("mystery_box (12.12): orderable only that day; the team sees which boxes to choose from", async () => {
    setNow(at(12));
    const o = await web({ items: [{ boxId: "GM-11", quantity: 1 }] });
    expect(o.quote.total).toBe(509);
    expect(adminNotification(o).html).toContain("GM-02/04/05/08");
    setNow(at(13));
    await expect(web({ items: [{ boxId: "GM-11", quantity: 1 }] })).rejects.toMatchObject({ code: "NOT_ON_SALE" });
  });

  it("gift fields (6.12, 16.12): kept only on the day that asks for them; the preferred number is given if free", async () => {
    setNow(at(6));
    const kid = await web({ advent: { childName: "Maria", engravingNames: "x" } });
    expect(kid.advent).toEqual({ childName: "Maria" });
    expect(customerConfirmation(kid).html).toContain("Maria");

    setNow(at(16));
    const items = [{ boxId: "GM-10", quantity: 1 }];
    const a = await web({ items, advent: { editionNumber: 7, engravingNames: "Ana & Ion" } });
    expect(a.editions?.[0].numbers).toEqual([7]);
    expect(a.advent).toMatchObject({ editionNumber: 7, editionNumberGranted: true, engravingNames: "Ana & Ion" });
    const b = await web({ items, advent: { editionNumber: 7 } });
    expect(b.editions?.[0].numbers).toEqual([1]);
    expect(b.advent?.editionNumberGranted).toBe(false);
  });

  it("second address (17.12): only with 2 featured boxes on that day", async () => {
    setNow(at(17));
    const secondAddress = { name: "Mihai", address: "str. Alta 2", boxId: "GM-04" };
    const two = [{ boxId: "GM-02", quantity: 1 }, { boxId: "GM-04", quantity: 1 }];
    const o = await web({ items: two, advent: { secondAddress } });
    expect(o.advent?.secondAddress).toEqual(secondAddress);
    expect(o.quote.delivery.fee).toBe(0);
    await expect(web({ items: [{ boxId: "GM-04", quantity: 1 }], advent: { secondAddress } })).rejects.toMatchObject({ code: "SECOND_ADDRESS_NOT_AVAILABLE" });
    setNow(at(5));
    await expect(web({ items: two, advent: { secondAddress } })).rejects.toBeInstanceOf(OrderError);
  });

  it("referral_pair (8.12): two orders that name each other get −15% once the team confirms", async () => {
    setNow(at(8));
    const a = await web({ buyer: { name: "Ana", email: "pair.a@test.giftme.invalid", phone: "068 100 200" }, advent: { pairWith: "069 300 400" } });
    const b = await web({ buyer: { name: "Bob", email: "pair.b@test.giftme.invalid", phone: "069 300 400" }, advent: { pairWith: "pair.a@test.giftme.invalid" } });
    const c = await web({ items: [{ boxId: "GM-02", quantity: 1 }, { boxId: "GM-01", quantity: 1 }], advent: { pairWith: "pair.a@test.giftme.invalid" } });
    expect(a.quote.offer).toBeNull();
    expect(a.quote.adventPerks).toContainEqual(expect.objectContaining({ kind: "pair", confirmed: false }));
    const pairs = adventPairs([a, b, c]);
    expect(pairs.find((p) => p.order.id === a.id)).toMatchObject({ partner: b, mutual: true });
    expect(pairs.find((p) => p.order.id === c.id)?.mutual).toBe(false);
    await expect(confirmAdventPair(a, c, "admin")).rejects.toMatchObject({ code: "NOT_A_PAIR" });

    setNow(at(9));
    await confirmAdventPair(a, b, "admin");
    for (const id of [a.id, b.id]) {
      const o = (await getOrder(id)) as Order;
      expect(o.quote.offer).toEqual({ id: "ADVENT", name: "ADVENT 8.12", discount: 87 });
      expect(o.quote.total).toBe(553);
      expect(o.advent?.pairOrderId).toBe(id === a.id ? b.id : a.id);
    }
  });

  it("Box Caritabil: no Advent discount, gift or free delivery, only the voucher for later", async () => {
    const charity = { charity: true } as const;
    // Prices: always full price, no Advent discount of any kind and no DUO/TRIO either.
    expect(q(at(19), [["GM-08", 1]], charity)).toMatchObject({ offer: null, total: 550, delivery: { fee: 0, reason: "charity_donation" } });
    expect(q(at(7), [["GM-02", 1], ["GM-04", 1]], charity)).toMatchObject({ offer: null, total: 1140 }); // nth_item
    expect(q(at(13), [["GM-05", 3]], charity)).toMatchObject({ offer: null, total: 1350 }); // nth_item
    expect(q(at(22), [["GM-02", 1], ["GM-04", 1]], charity).offer).toBeNull(); // bundle
    expect(q(at(10, "19:00"), [["GM-02", 1]], charity).offer).toBeNull(); // time_window
    expect(q(at(8), [["GM-02", 1]], { ...charity, advent: { pairConfirmed: true } }).offer).toBeNull(); // referral_pair
    expect(q(at(14), [["GM-02", 1]], charity)).not.toHaveProperty("adventClaim"); // first_orders
    expect(q(at(9), [["GM-02", 1]], { ...charity, code: { type: "ADVENT", code: "ADV9-X", day: "2026-12-09" } }).offer).toBeNull(); // promo_code
    // Extras: no gift, no free delivery perk; the voucher only.
    expect(q(at(6), [["GM-02", 1]], charity).adventPerks).toBeUndefined();
    expect(q(at(5), [["GM-02", 1]], charity).adventPerks).toBeUndefined();
    expect(perks(q(at(23), [["GM-02", 1]], charity))).toEqual(["voucher@23"]);

    // Orders: the first_orders counter isn't touched, a promo code isn't used up, the voucher is issued.
    const donate = (over: Record<string, unknown> = {}) =>
      createOrder({ ...input(when, over), charity: true }, { source: "web", now: when }).then((r) => r.order);
    setNow(at(14));
    const d14 = await donate();
    expect(d14.quote.offer).toBeNull();
    expect(d14.quote.total).toBe(580);
    expect((await web()).quote.offer).toMatchObject({ id: "ADVENT", discount: 145 });

    setNow(at(9));
    const { created } = await createAdventPromoCodes({ day: "2026-12-09", count: 1, maxUses: 1 });
    const d9 = await donate({ code: created[0] });
    expect(d9.quote.offer).toBeNull();
    expect(d9.code).toMatchObject({ applied: false, rejected: "charity" });
    expect((await web({ code: created[0] })).code?.applied).toBe(true); // the single use was still free

    setNow(at(23));
    const d23 = await donate();
    expect(d23.quote.offer).toBeNull();
    expect(d23.advent?.voucher?.code).toMatch(/^CADOU23-/);
    expect(adventDayOn("2026-12-23")?.voucher).toBeDefined();
  });
});
