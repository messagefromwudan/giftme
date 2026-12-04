import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BOXES,
  charityAllowed,
  charityOffered,
  chisinauDate,
  editionLabel,
  editionOpenOn,
  getBox,
  orderableBoxes,
} from "./catalog";
import { quote } from "./pricing";
import { MemoryDb, setDb } from "./db";
import {
  assertEditionsAvailable,
  confirmOrder,
  createOrder,
  deliveryDateBounds,
  editionStocks,
  getOrder,
  updateStatus,
  type Order,
} from "./orders";
import { adminNotification, customerConfirmation } from "./emails";
import { ordersCsv } from "./export";
import { publicOrder } from "./http";
import { catalogDocument } from "./agent";
import { canOrder, editionView } from "@/components/limited/state";

// BOX 2027 · AQUA EDITION (GM-10): 50 numbered boxes, 650 MDL, orders until 29 December 2026
// 23:59 Chișinău time or until sold out, delivered by 31 December 2026; the usual best single
// offer applies; never a Box Caritabil.

const GM10 = getBox("GM-10")!;
const chisinau = (iso: string) => chisinauDate(new Date(iso));

let n = 0;
const email = () => `limited.${Date.now().toString(36)}.${++n}@test.giftme.invalid`;

const input = (over: Record<string, unknown> = {}) => ({
  lang: "ro",
  items: [{ boxId: "GM-10", quantity: 1 }],
  buyer: { name: "Ana Test", email: email(), phone: "068000000" },
  recipient: { name: "Ion" },
  delivery: { zone: "chisinau", address: "str. Exemplu 1", date: deliveryDateBounds().min },
  payment: "cash",
  acceptTerms: true,
  ...over,
});

const web = (over: Record<string, unknown> = {}) => createOrder(input(over), { source: "web" }).then((r) => r.order);
const numbersOf = (o: Order) => o.editions?.find((e) => e.boxId === "GM-10")?.numbers ?? [];
const remaining = async () => (await editionStocks()).find((e) => e.boxId === "GM-10")!.remaining;

describe("the GM-10 catalog entry", () => {
  it("is BOX 2027 · AQUA EDITION, 650 MDL, 50 numbered boxes until 29.12.2026, delivered by 31.12, aqua accent", () => {
    expect(GM10).toMatchObject({
      id: "GM-10",
      slug: "gm-10",
      name: "BOX 2027 · AQUA EDITION",
      price: 650,
      accent: "#85CED1",
      limited: { total: 50, ordersUntil: "2026-12-29", deliverBy: "2026-12-31" },
    });
    expect(GM10.tagline.ro).toBe("Primul tău cadou din 2027, în culoarea anului.");
    expect(GM10.tagline.en).toBe("Your first gift of 2027, in the colour of the year.");
    expect(GM10.contents).toHaveLength(6);
    // After it only the Advent mystery box (GM-11), sold on 12.12 only.
    expect(BOXES.map((b) => b.id).slice(-2)).toEqual(["GM-10", "GM-11"]);
  });

  it("has the closed box as main photo and the open box in the gallery, both on disk", () => {
    expect(GM10.photo?.src).toBe("/img/cutii/gm-10.jpg");
    expect(GM10.gallery?.map((p) => p.src)).toEqual(["/img/cutii/gm-10-deschis.jpg"]);
    for (const p of [GM10.photo!, ...GM10.gallery!]) expect(existsSync(join(process.cwd(), "public", p.src)), p.src).toBe(true);
  });

  it("numbers read like the lid: Nr. 01/50 … Nr. 50/50", () => {
    expect(editionLabel(1, 50)).toBe("Nr. 01/50");
    expect(editionLabel(7, 50)).toBe("Nr. 07/50");
    expect(editionLabel(50, 50)).toBe("Nr. 50/50");
  });

  it("is published to agents as a numbered limited edition, not eligible for Box Caritabil", () => {
    const b = catalogDocument().boxes.find((x) => x.id === "GM-10")!;
    expect(b.availability).toBe("limited_edition");
    expect(b.limited_edition).toMatchObject({ total: 50, orders_until: "2026-12-29", deliver_by: "2026-12-31", charity_box_eligible: false });
  });
});

describe("GM-10 and offers", () => {
  const at = (items: [string, number][], iso = "2026-12-10T12:00:00+02:00") =>
    quote({ items: items.map(([boxId, quantity]) => ({ boxId, quantity })), zone: "chisinau", now: new Date(iso) });

  it("one box: 650 MDL + 60 MDL delivery, no offer", () => {
    const r = at([["GM-10", 1]]);
    expect(r.offer).toBeNull();
    expect(r.total).toBe(710);
  });

  it("takes part in the best single offer (DUO, TRIO), never stacked", () => {
    expect(at([["GM-10", 2]])).toMatchObject({ offer: { id: "DUO", discount: 130 }, total: 1170 });
    expect(at([["GM-10", 3]])).toMatchObject({ offer: { id: "TRIO", discount: 293 }, total: 1657 });
    // 4 December: BOX BEAUTY −10% (45 MDL) loses to DUO on GM-10 + GM-05 (110 MDL).
    expect(at([["GM-10", 1], ["GM-05", 1]], "2026-12-04T12:00:00+02:00").offer).toMatchObject({ id: "DUO", discount: 110 });
  });

  it("is never a Box Caritabil, alone or in a mixed cart", async () => {
    expect(charityOffered(["GM-10"], "2026-12-10")).toBe(false);
    expect(charityAllowed(["GM-10"], "2026-12-10")).toBe(false);
    expect(charityAllowed(["GM-10", "GM-05"], "2026-12-10")).toBe(false);
    expect(() => quote({ items: [{ boxId: "GM-10", quantity: 1 }], zone: "chisinau", charity: true, now: new Date("2026-12-10T12:00:00+02:00") })).toThrow(
      expect.objectContaining({ code: "CHARITY_NOT_AVAILABLE" }),
    );
  });
});

describe("the order deadline (29 December 2026, 23:59 Chișinău time)", () => {
  const q = (iso: string) => quote({ items: [{ boxId: "GM-10", quantity: 1 }], zone: "chisinau", now: new Date(iso) });

  it("prices until 23:59 on the 29th and refuses from midnight", () => {
    // 29.12 is also the Advent day of BOX 2027 −10%: 585 + 60 MDL delivery.
    expect(q("2026-12-29T23:59:00+02:00").total).toBe(645);
    expect(() => q("2026-12-30T00:00:00+02:00")).toThrow(expect.objectContaining({ code: "EDITION_CLOSED" }));
    expect(() => q("2026-12-31T12:00:00+02:00")).toThrow(expect.objectContaining({ code: "EDITION_CLOSED" }));
    // 29 Dec 22:30 UTC is already 30 Dec 00:30 in Chișinău.
    expect(() => q("2026-12-29T22:30:00Z")).toThrow(expect.objectContaining({ code: "EDITION_CLOSED" }));
    expect(editionOpenOn(GM10, chisinau("2026-12-29T21:30:00Z"))).toBe(true);
  });

  it("other boxes are not affected", () => {
    expect(quote({ items: [{ boxId: "GM-01", quantity: 1 }], zone: "chisinau", now: new Date("2027-01-05T12:00:00+02:00") }).total).toBe(500);
  });

  it("after the 29th the order button disappears and the box leaves the recommendations", () => {
    const stock = { total: 50, remaining: 12 };
    expect(canOrder(editionView(GM10, "2026-12-29", stock))).toBe(true);
    expect(editionView(GM10, "2026-12-30", stock).state).toBe("closed");
    expect(canOrder(editionView(GM10, "2026-12-30", stock))).toBe(false);
    expect(canOrder(editionView(GM10, "2027-01-15", null))).toBe(false);
    expect(orderableBoxes(new Date("2026-12-29T23:00:00+02:00")).map((b) => b.id)).toContain("GM-10");
    expect(orderableBoxes(new Date("2026-12-30T00:00:00+02:00")).map((b) => b.id)).not.toContain("GM-10");
    // Everything else stays, except the mystery box, which exists only on 12.12.
    expect(orderableBoxes(new Date("2026-12-30T00:00:00+02:00"))).toHaveLength(BOXES.length - 2);
  });

  it("no button before the date and the stock are known (static page before hydration)", () => {
    expect(canOrder(editionView(GM10, null, { total: 50, remaining: 50 }))).toBe(false);
    expect(editionView(GM10, "2026-12-10", null).state).toBe("loading");
    expect(editionView(GM10, "2026-12-10", null, true).state).toBe("unknown");
    expect(canOrder(editionView(GM10, "2026-12-10", null, true))).toBe(false);
    // Boxes that aren't limited editions are always orderable.
    expect(canOrder(editionView(getBox("GM-01")!, null, null))).toBe(true);
  });
});

describe("stock and numbering", () => {
  beforeEach(() => {
    setDb(new MemoryDb());
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T12:00:00+02:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
    setDb(undefined);
  });

  it("starts at 50 and goes down by one with each confirmed order", async () => {
    expect(await remaining()).toBe(50);
    await web();
    expect(await remaining()).toBe(49);
    await web();
    expect(await remaining()).toBe(48);
    // An order of 3 takes 3.
    await web({ items: [{ boxId: "GM-10", quantity: 3 }] });
    expect(await remaining()).toBe(45);
    // Other boxes don't touch it.
    await web({ items: [{ boxId: "GM-01", quantity: 1 }] });
    expect(await remaining()).toBe(45);
  });

  it("gives each order the next free number, in order, and saves it on the order", async () => {
    const a = await web();
    const b = await web();
    const c = await web({ items: [{ boxId: "GM-10", quantity: 2 }, { boxId: "GM-04", quantity: 1 }] });
    expect(numbersOf(a)).toEqual([1]);
    expect(numbersOf(b)).toEqual([2]);
    expect(numbersOf(c)).toEqual([3, 4]);
    expect((await getOrder(b.id))?.editions).toEqual([{ boxId: "GM-10", name: "BOX 2027 · AQUA EDITION", numbers: [2], total: 50 }]);
    expect(publicOrder(c).editions[0].labels).toEqual(["Nr. 03/50", "Nr. 04/50"]);
  });

  it("never gives the same number twice, even with 60 orders at once: exactly 50 succeed", async () => {
    const results = await Promise.allSettled(Array.from({ length: 60 }, () => web()));
    const ok = results.filter((r): r is PromiseFulfilledResult<Order> => r.status === "fulfilled").map((r) => r.value);
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(50);
    expect(failed).toHaveLength(10);
    for (const f of failed) expect(f.reason).toMatchObject({ code: "SOLD_OUT" });
    const all = ok.flatMap(numbersOf).sort((x, y) => x - y);
    expect(all).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(await remaining()).toBe(0);
  });

  it("at 0 the box can't be bought: quote check, website order and agent order all say SOLD_OUT", async () => {
    await web({ items: [{ boxId: "GM-10", quantity: 50 }] });
    expect(await remaining()).toBe(0);
    expect((await editionStocks())[0]).toMatchObject({ remaining: 0, open: false });
    expect(canOrder(editionView(GM10, "2026-12-10", { total: 50, remaining: 0 }))).toBe(false);
    expect(editionView(GM10, "2026-12-10", { total: 50, remaining: 0 }).state).toBe("soldout");
    await expect(assertEditionsAvailable([{ boxId: "GM-10", quantity: 1 }])).rejects.toMatchObject({ code: "SOLD_OUT" });
    await expect(web()).rejects.toMatchObject({ code: "SOLD_OUT" });
    await expect(createOrder(input(), { source: "agent_api", idempotencyKey: "k-soldout" })).rejects.toMatchObject({ code: "SOLD_OUT" });
    // A failed order is not saved and takes nothing.
    expect(await remaining()).toBe(0);
  });

  it("refuses more boxes than are left, and says how many are left", async () => {
    await web({ items: [{ boxId: "GM-10", quantity: 48 }] });
    await expect(web({ items: [{ boxId: "GM-10", quantity: 3 }] })).rejects.toMatchObject({
      code: "SOLD_OUT",
      details: { boxId: "GM-10", remaining: 2 },
    });
    const last = await web({ items: [{ boxId: "GM-10", quantity: 2 }] });
    expect(numbersOf(last)).toEqual([49, 50]);
  });

  it("delivery must be on 31 December 2026 at the latest, also in a mixed cart", async () => {
    const gm10 = [{ boxId: "GM-10" }];
    expect(deliveryDateBounds(new Date(), gm10)).toMatchObject({ min: "2026-12-12", max: "2026-12-31" });
    expect(deliveryDateBounds(new Date(), [{ boxId: "GM-01" }, { boxId: "GM-10" }]).max).toBe("2026-12-31");
    // Other boxes keep their 180-day window.
    expect(deliveryDateBounds(new Date(), [{ boxId: "GM-01" }]).max).toBe("2027-06-08");
    // Last order day: the earliest delivery (2 days) is still 31 December.
    expect(deliveryDateBounds(new Date("2026-12-29T23:59:00+02:00"), gm10)).toMatchObject({ min: "2026-12-31", max: "2026-12-31" });
    const ok = await web({ delivery: { zone: "chisinau", address: "str. Exemplu 1", date: "2026-12-31" } });
    expect(ok.delivery.date).toBe("2026-12-31");
    await expect(web({ delivery: { zone: "chisinau", address: "str. Exemplu 1", date: "2027-01-01" } })).rejects.toMatchObject({
      code: "INVALID_DATE",
    });
    await expect(
      web({ items: [{ boxId: "GM-10", quantity: 1 }, { boxId: "GM-02", quantity: 1 }], delivery: { zone: "chisinau", address: "str. Exemplu 1", date: "2027-01-02" } }),
    ).rejects.toMatchObject({ code: "INVALID_DATE" });
    // The refused orders took no number.
    expect(await remaining()).toBe(49);
  });

  it("refuses orders after 29 December even with stock left", async () => {
    vi.setSystemTime(new Date("2026-12-30T00:00:00+02:00"));
    await expect(web({ delivery: { zone: "chisinau", address: "str. Exemplu 1", date: deliveryDateBounds().min } })).rejects.toMatchObject({
      code: "EDITION_CLOSED",
    });
    expect(await remaining()).toBe(50);
  });

  it("a cancelled order gives its number back; the next order takes the lowest free one", async () => {
    const a = await web();
    const b = await web();
    await web();
    await updateStatus(b, "cancelled", "admin");
    expect(b.editions).toBeUndefined();
    expect(b.history.at(-1)?.note).toContain("Nr. 02/50");
    expect(await remaining()).toBe(48);
    const d = await web();
    expect(numbersOf(d)).toEqual([2]);
    expect(numbersOf(a)).toEqual([1]);
  });

  it("bringing back a cancelled order takes a free number again, or fails when sold out", async () => {
    const a = await web();
    await updateStatus(a, "cancelled", "admin");
    await updateStatus(a, "received", "admin");
    expect(numbersOf(a)).toEqual([1]);
    await updateStatus(a, "cancelled", "admin");
    await web({ items: [{ boxId: "GM-10", quantity: 50 }] });
    await expect(updateStatus(a, "received", "admin")).rejects.toMatchObject({ code: "SOLD_OUT" });
  });

  it("an agent order takes its number only when the buyer approves it", async () => {
    const { order } = await createOrder(input(), { source: "agent_api", idempotencyKey: "k-agent-1" });
    expect(order.status).toBe("awaiting_approval");
    expect(order.editions).toBeUndefined();
    expect(await remaining()).toBe(50);
    await web();
    const confirmed = await confirmOrder(order, "buyer-approval");
    expect(confirmed.status).toBe("received");
    expect(numbersOf(confirmed)).toEqual([2]);
    expect(await remaining()).toBe(48);
  });

  it("an agent order approved after the edition sold out is cancelled, with SOLD_OUT", async () => {
    const { order } = await createOrder(input(), { source: "mcp", idempotencyKey: "k-agent-2" });
    await web({ items: [{ boxId: "GM-10", quantity: 50 }] });
    await expect(confirmOrder(order, "buyer-approval")).rejects.toMatchObject({ code: "SOLD_OUT" });
    expect((await getOrder(order.id))?.status).toBe("cancelled");
  });

  it("the number is in the confirmation email, the team's email and the export", async () => {
    for (let i = 0; i < 6; i++) await web();
    const seventh = await web();
    expect(numbersOf(seventh)).toEqual([7]);
    expect(customerConfirmation(seventh).html).toContain("Nr. 07/50");
    expect(customerConfirmation({ ...seventh, lang: "en" }).html).toContain("Nr. 07/50");
    const admin = adminNotification(seventh);
    expect(admin.subject).toContain("Nr. 07/50");
    expect(admin.html).toContain("de tipărit pe cutie");
    expect(ordersCsv([seventh])).toContain("GM-10 Nr. 07/50");
  });
});

describe("MemoryDb edition store (same behaviour as the Supabase functions)", () => {
  it("claims atomically, is idempotent per order and releases", async () => {
    const d = new MemoryDb();
    expect(await d.claimEdition("GM-10", "GM-1", 2)).toEqual([1, 2]);
    expect(await d.claimEdition("GM-10", "GM-1", 2)).toEqual([1, 2]);
    expect(await d.claimEdition("GM-10", "GM-2", 49)).toBeNull();
    expect(await d.editionStock("GM-10")).toEqual({ total: 50, remaining: 48 });
    expect(await d.releaseEdition("GM-10", "GM-1")).toBe(2);
    expect(await d.claimEdition("GM-10", "GM-3", 1)).toEqual([1]);
    await expect(d.claimEdition("GM-01", "GM-4", 1)).rejects.toThrow();
  });
});
