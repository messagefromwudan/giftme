import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOXES, CHARITY, charityAllowed, charityOffered, charityOpenOn, chisinauDate } from "./catalog";
import { quote, QuoteError } from "./pricing";
import { MemoryDb, db, setDb } from "./db";
import { checkCode, createPassItOnCode, referralCredits } from "./codes";
import { charityTotals, createOrder, deliveryDateBounds, orderInputSchema } from "./orders";
import { customerConfirmation, adminNotification } from "./emails";
import { ordersCsv } from "./export";

// "Box Caritabil" (Christmas 2026, with CEEF): only BOX ROMANCE, CREATIVE, BEAUTY, PENTRU TINE and
// SPECIAL, only until 24 December 2026 23:59 Chișinău time; a donated box needs no address.

const ELIGIBLE = ["GM-02", "GM-04", "GM-05", "GM-06", "GM-08"];
const NOT_ELIGIBLE = ["GM-01", "GM-03", "GM-07", "GM-09"];
const chisinau = (iso: string) => chisinauDate(new Date(iso));

describe("the Box Caritabil checkbox", () => {
  it("is configured for exactly the five boxes, until 24.12.2026, +10%, with CEEF", () => {
    expect([...CHARITY.boxIds].sort()).toEqual(ELIGIBLE);
    expect(CHARITY.endsOn).toBe("2026-12-24");
    expect(CHARITY.giftMePercent).toBe(10);
    expect(CHARITY.partner.id).toBe("CEEF");
    expect(CHARITY.text.checkbox.ro).toBe(
      "Box Caritabil ❤ – donez acest box prin «Cutia Speranței» (CEEF). GiftMe adaugă +10%.",
    );
  });

  it("shows only on the five eligible boxes", () => {
    for (const id of ELIGIBLE) expect(charityOffered([id], "2026-12-04"), id).toBe(true);
    for (const id of NOT_ELIGIBLE) expect(charityOffered([id], "2026-12-04"), id).toBe(false);
    expect(BOXES.filter((b) => charityOffered([b.id], "2026-12-10")).map((b) => b.id)).toEqual(ELIGIBLE);
  });

  it("shows until 24 December inclusive and disappears on the 25th", () => {
    expect(charityOffered(["GM-05"], "2026-12-24")).toBe(true);
    expect(charityOffered(["GM-05"], "2026-12-25")).toBe(false);
    expect(charityOffered(["GM-05"], "2026-12-31")).toBe(false);
    expect(charityOffered(["GM-05"], "2027-01-10")).toBe(false);
    // Unknown date (static page before hydration): never shown.
    expect(charityOffered(["GM-05"], null)).toBe(false);
  });

  it("ends at 23:59 Chișinău time, not at UTC midnight", () => {
    expect(charityOpenOn(chisinau("2026-12-24T23:59:00+02:00"))).toBe(true);
    expect(charityOpenOn(chisinau("2026-12-25T00:00:00+02:00"))).toBe(false);
    // 24 Dec 22:30 UTC is already 00:30 on 25 Dec in Chișinău.
    expect(charityOpenOn(chisinau("2026-12-24T22:30:00Z"))).toBe(false);
    expect(charityOpenOn(chisinau("2026-12-24T21:30:00Z"))).toBe(true);
  });

  it("in the cart: shown when one box is eligible, usable only when every box is", () => {
    expect(charityOffered(["GM-01", "GM-05"], "2026-12-04")).toBe(true);
    expect(charityAllowed(["GM-01", "GM-05"], "2026-12-04")).toBe(false);
    expect(charityAllowed(["GM-02", "GM-05"], "2026-12-04")).toBe(true);
    expect(charityAllowed([], "2026-12-04")).toBe(false);
    expect(charityAllowed(["GM-05"], "2026-12-25")).toBe(false);
  });
});

describe("charity quote", () => {
  const at = (iso: string, items: [string, number][], charity = true) =>
    quote({ items: items.map(([boxId, quantity]) => ({ boxId, quantity })), zone: "chisinau", charity, now: new Date(iso) });

  it("keeps the price, delivery is free, GiftMe adds 10% outside the total", () => {
    const r = at("2026-12-10T12:00:00+02:00", [["GM-06", 1]]);
    expect(r.subtotal).toBe(570);
    expect(r.offer).toBeNull();
    expect(r.delivery).toEqual({ fee: 0, reason: "charity_donation" });
    expect(r.total).toBe(570);
    expect(r.charity).toEqual({ partner: "CEEF", percent: 10, giftMeAdds: 57 });
  });

  it("always full price (GiftMe already adds +10%): no Advent, DUO, TRIO, ECHIPĂ, code or credit", () => {
    // 4 December: BOX BEAUTY −10% for everyone else; a donated one is paid at 450 MDL.
    const advent = at("2026-12-04T12:00:00+02:00", [["GM-05", 1]]);
    expect(advent.offer).toBeNull();
    expect(advent.total).toBe(450);
    expect(advent.charity?.giftMeAdds).toBe(45);
    // 2 boxes (DUO for everyone else): 580 + 560 = 1140, no discount.
    const duo = at("2026-12-10T12:00:00+02:00", [["GM-02", 1], ["GM-04", 1]]);
    expect(duo.offer).toBeNull();
    expect(duo.offerSource).toBeNull();
    expect(duo.total).toBe(1140);
    expect(duo.charity?.giftMeAdds).toBe(114);
    // 3 boxes (TRIO) and 10 boxes (ECHIPĂ): full price too.
    expect(at("2026-12-10T12:00:00+02:00", [["GM-05", 3]])).toMatchObject({ offer: null, total: 1350 });
    expect(at("2026-12-10T12:00:00+02:00", [["GM-05", 10]])).toMatchObject({ offer: null, total: 4500 });
    // The same carts without Box Caritabil do get the quantity offers.
    expect(at("2026-12-10T12:00:00+02:00", [["GM-05", 3]], false).offer?.id).toBe("TRIO");
    expect(at("2026-12-10T12:00:00+02:00", [["GM-05", 10]], false).offer?.id).toBe("ECHIPA");
    // Codes and credits don't apply either.
    const items = [{ boxId: "GM-05", quantity: 1 }];
    const now = new Date("2026-12-10T12:00:00+02:00");
    expect(quote({ items, zone: "chisinau", charity: true, now, code: { type: "PASS_IT_ON", code: "X" } }).offer).toBeNull();
    expect(quote({ items, zone: "chisinau", charity: true, now, referralCredit: true }).offer).toBeNull();
  });

  it("ordinary quotes have no charity part", () => {
    expect(at("2026-12-10T12:00:00+02:00", [["GM-06", 1]], false).charity).toBeUndefined();
  });

  it("is refused for other boxes, mixed carts and after 24 December", () => {
    const refused = (iso: string, items: [string, number][]) => {
      try {
        at(iso, items);
        return null;
      } catch (e) {
        expect(e).toBeInstanceOf(QuoteError);
        return (e as QuoteError).code;
      }
    };
    for (const id of NOT_ELIGIBLE) expect(refused("2026-12-10T12:00:00+02:00", [[id, 1]]), id).toBe("CHARITY_NOT_AVAILABLE");
    expect(refused("2026-12-10T12:00:00+02:00", [["GM-05", 1], ["GM-01", 1]])).toBe("CHARITY_NOT_AVAILABLE");
    expect(refused("2026-12-24T23:59:00+02:00", [["GM-05", 1]])).toBeNull();
    expect(refused("2026-12-25T00:00:00+02:00", [["GM-05", 1]])).toBe("CHARITY_NOT_AVAILABLE");
  });
});

describe("charity orders", () => {
  let n = 0;
  const email = () => `santa.${Date.now().toString(36)}.${++n}@test.giftme.invalid`;
  const charityInput = (over: Record<string, unknown> = {}) => ({
    lang: "ro",
    items: [{ boxId: "GM-05", quantity: 1 }],
    buyer: { name: "Ana Popescu", email: email(), phone: "068 000 000" },
    charity: true,
    acceptTerms: true,
    ...over,
  });

  beforeEach(() => {
    setDb(new MemoryDb());
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T12:00:00+02:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("need no address, recipient, date or personalization, and are saved with charity = true", async () => {
    const { order } = await createOrder(charityInput(), { source: "web" });
    expect(order.status).toBe("received");
    expect(order.charity).toBe(true);
    expect(order.delivery).toEqual({ zone: "chisinau", city: "", address: "", date: "" });
    expect(order.recipient.name).toBe("");
    expect(order.payment).toBe("transfer");
    expect(order.quote.total).toBe(450); // no delivery fee
    expect(order.quote.charity?.giftMeAdds).toBe(45);
    expect(order.charityCard).toBe("De la cineva care s-a gândit la tine ❤");
  });

  it("drop any name or personalization sent, and keep the customer's anonymous message", async () => {
    const { order } = await createOrder(
      charityInput({
        charityCard: "Crăciun fericit!",
        recipient: { name: "Ion" },
        personalization: { engraving: "Pentru Ion" },
        delivery: { zone: "moldova", city: "Bălți", address: "str. Exemplu 1", date: "2020-01-01" },
        payment: "cash",
      }),
      { source: "web" },
    );
    expect(order.charityCard).toBe("Crăciun fericit!");
    expect(order.recipient.name).toBe("");
    expect(order.personalization.engraving).toBe("");
    expect(order.delivery.address).toBe("");
    expect(order.payment).toBe("transfer");
  });

  it("an ordinary order still needs the recipient, the address and the date", () => {
    const base = { lang: "ro", items: [{ boxId: "GM-05", quantity: 1 }], buyer: { name: "Ana", email: email(), phone: "068000000" }, payment: "cash", acceptTerms: true };
    const r = orderInputSchema.safeParse(base);
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join("."));
    expect(paths).toEqual(expect.arrayContaining(["recipient.name", "delivery.address", "delivery.date"]));
    const ok = orderInputSchema.safeParse({
      ...base,
      recipient: { name: "Ion" },
      delivery: { zone: "chisinau", address: "str. Exemplu 1", date: deliveryDateBounds().min },
    });
    expect(ok.success).toBe(true);
    expect(ok.data?.charity).toBeUndefined();
  });

  it("are refused for other boxes, after 24 December and outside the website", async () => {
    await expect(createOrder(charityInput({ items: [{ boxId: "GM-01", quantity: 1 }] }), { source: "web" })).rejects.toMatchObject({
      code: "CHARITY_NOT_AVAILABLE",
    });
    await expect(createOrder(charityInput(), { source: "agent_api" })).rejects.toMatchObject({ code: "CHARITY_WEB_ONLY" });
    vi.setSystemTime(new Date("2026-12-25T00:00:00+02:00"));
    await expect(createOrder(charityInput(), { source: "web" })).rejects.toMatchObject({ code: "CHARITY_NOT_AVAILABLE" });
  });

  it("never use up a code or a REFER A FRIEND credit (the donation pays full price)", async () => {
    const pass = await createPassItOnCode("TEST-CHARITY-1");
    const { order } = await createOrder(charityInput({ code: pass.code, items: [{ boxId: "GM-05", quantity: 2 }] }), { source: "web" });
    expect(order.quote).toMatchObject({ offer: null, total: 900 });
    expect(order.code).toMatchObject({ applied: false, rejected: "charity" });
    expect(await checkCode(pass.code, "other@test.giftme.invalid")).toMatchObject({ ok: true });

    const buyer = { name: "Ana Popescu", email: email(), phone: "068 000 000" };
    await db().addCredit(buyer.email);
    const { order: withCredit } = await createOrder(charityInput({ buyer }), { source: "web" });
    expect(withCredit.quote.offer).toBeNull();
    expect(await referralCredits(buyer.email)).toBe(1);
  });

  it("send the Santa confirmation email, and admin counts donated boxes and GiftMe's +10%", async () => {
    const { order: a } = await createOrder(charityInput({ items: [{ boxId: "GM-05", quantity: 2 }] }), { source: "web" });
    const { order: b } = await createOrder(charityInput({ items: [{ boxId: "GM-08", quantity: 1 }] }), { source: "web" });
    const mail = customerConfirmation(a);
    expect(mail.html).toContain("Mulțumim, Moș Crăciun! 🎅");
    expect(mail.html).toContain("Boxul tău ajunge la cineva care are nevoie, prin campania «Cutia Speranței» de la CEEF.");
    expect(mail.html).not.toContain("/mesaj/nou/");
    expect(adminNotification(b).subject).toMatch(/^❤ Box Caritabil/);

    const ordinary = { ...a, id: "GM-1", charity: undefined, quote: { ...a.quote, charity: undefined } };
    const cancelled = { ...b, id: "GM-2", status: "cancelled" as const };
    // 2 × 450 → +90, 1 × 550 → +55; cancelled and ordinary orders don't count.
    expect(charityTotals([a, b, ordinary, cancelled])).toEqual({ orders: 2, boxes: 3, giftMeAdds: 145 });
    expect(ordersCsv([a])).toContain("Donație");
  });
});
