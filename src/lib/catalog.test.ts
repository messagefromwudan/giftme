import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { catalogDocument } from "./agent";
import { llmsFullTxt } from "./agent-docs";
import { ADVENT, BOXES, CUSTOM_BOX_ID, RULES, SITE, adventDayNumber, adventDayOn, adventOfferName, adventTypes, getBox } from "./catalog";

/** Width and height from a baseline/progressive JPEG's SOF marker. */
function jpegSize(buf: Buffer) {
  let i = 2;
  while (i < buf.length) {
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("no SOF marker");
}

describe("box photos", () => {
  it("every box has a photo except GM-09 and the Advent mystery box GM-11 (illustrations)", () => {
    for (const b of BOXES) expect(Boolean(b.photo), b.id).toBe(b.id !== "GM-09" && b.id !== "GM-11");
  });

  it("every photo file exists in /public with the width and height the catalog declares", () => {
    for (const b of BOXES) {
      if (!b.photo) continue;
      const file = readFileSync(join(process.cwd(), "public", b.photo.src));
      expect(jpegSize(file), b.id).toEqual({ width: b.photo.width, height: b.photo.height });
    }
  });

  it("alt text exists in both languages and names the box, never a third-party brand", () => {
    const brands = /chanel|coco|mala|biodance|rodo|sweetland|candle cycle|spotify/i;
    for (const b of BOXES) {
      if (!b.photo) continue;
      for (const alt of [b.photo.alt.ro, b.photo.alt.en]) {
        expect(alt, b.id).toContain(b.name);
        expect(alt, b.id).not.toMatch(brands);
      }
    }
  });

  it("catalog.json and llms-full.txt publish the same absolute photo URLs", () => {
    const full = llmsFullTxt();
    for (const b of catalogDocument().boxes) {
      const box = BOXES.find((x) => x.id === b.id)!;
      if (!box.photo) {
        expect(b.image).toBeNull();
        continue;
      }
      const url = `${SITE.url}${box.photo.src}`;
      expect(b.image).toMatchObject({ url, width: box.photo.width, height: box.photo.height });
      expect(full).toContain(`- Photo: ${url}`);
    }
  });
});

describe("advent schedule", () => {
  it("has unique, real December dates of the advent year", () => {
    const dates = ADVENT.days.map((d) => d.date);
    expect(new Set(dates).size).toBe(dates.length);
    for (const date of dates) {
      expect(date, date).toMatch(new RegExp(`^${ADVENT.year}-12-(0[1-9]|[12]\\d|3[01])$`));
      expect(new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10), date).toBe(date);
      expect(date <= RULES.offersValidUntil, date).toBe(true);
    }
  });

  it("names only real boxes (never GM-09), whole percents between 1 and 90, valid windows and dates", () => {
    const real = (id: string) => {
      const box = getBox(id);
      return Boolean(box && !box.custom && id !== CUSTOM_BOX_ID);
    };
    for (const d of ADVENT.days) {
      expect(d.title.ro.length > 0 && d.title.en.length > 0, d.date).toBe(true);
      if (d.boxIds !== "all") for (const id of d.boxIds) expect(real(id), `${d.date} ${id}`).toBe(true);
      if (d.requiresBox) expect(real(d.requiresBox), d.date).toBe(true);
      if (d.product) expect(getBox(d.product)?.sellOn?.from, d.date).toBe(d.date);
      const x = d.discount;
      const pct = x && "percent" in x ? x.percent : undefined;
      if (pct !== undefined) expect(Number.isInteger(pct) && pct >= 1 && pct <= 90, d.date).toBe(true);
      if (x?.type === "fixed_price") expect(Number.isInteger(x.price) && x.price > 0, d.date).toBe(true);
      if (x?.type === "nth_item_percent") expect(x.n >= 2, d.date).toBe(true);
      if (d.window) {
        expect(d.window.from < d.window.until, d.date).toBe(true);
        expect(d.window.from.slice(0, 10), d.date).toBe(d.date);
      }
      if (d.voucher) {
        expect(d.voucher.validFrom <= d.voucher.validUntil, d.date).toBe(true);
        expect(d.voucher.validFrom > d.date, d.date).toBe(true);
        for (const id of d.voucher.boxIds) expect(real(id), d.date).toBe(true);
      }
      if (d.deliveryDate) expect(d.deliveryDate > d.date, d.date).toBe(true);
      if (d.instagramOnly) expect(d.discount ?? d.gift ?? d.freeDelivery ?? d.voucher, d.date).toBeUndefined();
    }
  });

  it("keeps the first four days and has a door for every day from 1 to 31 December", () => {
    expect(adventDayOn("2026-12-01")).toMatchObject({ boxIds: ["GM-08"], discount: { type: "percent", percent: 20 } });
    expect(adventDayOn("2026-12-02")).toMatchObject({ boxIds: ["GM-02"], discount: { type: "percent", percent: 15 } });
    expect(adventDayOn("2026-11-30")).toBeUndefined();
    expect(ADVENT.days.map((d) => Number(d.date.slice(8)))).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
  });

  it("says which kinds of offer each day combines", () => {
    const t = (d: number) => adventTypes(adventDayOn(`2026-12-${String(d).padStart(2, "0")}`)!);
    expect(t(5)).toEqual(["free_delivery"]);
    expect(t(10)).toEqual(["percent", "time_window"]);
    expect(t(12)).toEqual(["mystery_box"]);
    expect(t(14)).toEqual(["percent", "first_orders"]);
    expect(t(27)).toEqual(["new_customer", "free_delivery"]);
    expect(t(30)).toEqual(["percent", "delivery_date_fixed"]);
    expect(t(31)).toEqual(["issue_voucher"]);
    // Every kind the director listed is used at least once.
    const all = new Set(ADVENT.days.flatMap((d) => adventTypes(d)));
    for (const k of ["percent", "nth_item_percent", "bundle_percent", "free_delivery", "fixed_price", "gift_note", "promo_code", "first_orders", "time_window", "new_customer", "issue_voucher", "referral_pair", "mystery_box", "delivery_date_fixed"]) {
      expect(all.has(k as never), k).toBe(true);
    }
  });

  it("names no other shop or product brand in any title or text (GiftMe's own Instagram page is fine)", () => {
    const text = JSON.stringify(ADVENT.days);
    for (const brand of ["Glovo", "Coca", "Starbucks", "Lindt", "IKEA"]) expect(text).not.toContain(brand);
  });

  it("names the offer \"ADVENT d.12\" and knows which dates are in the calendar", () => {
    expect(adventOfferName("2026-12-02")).toBe("ADVENT 2.12");
    expect(adventOfferName("2026-12-24")).toBe("ADVENT 24.12");
    expect(adventDayNumber("2026-12-01")).toBe(1);
    expect(adventDayNumber("2026-12-31")).toBe(31);
    expect(adventDayNumber("2026-11-30")).toBeNull();
    expect(adventDayNumber("2027-01-01")).toBeNull();
    expect(adventDayNumber(null)).toBeNull();
  });
});
