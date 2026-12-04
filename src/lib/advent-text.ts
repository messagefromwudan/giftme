// What each Advent day says on the site, to agents and in the chat assistant: a short sticker and
// one sentence per condition or extra, in Romanian and English. Built from the day's data in
// ADVENT (catalog.ts), so the words always match what pricing.ts applies. No third-party brands.

import { SITE, getBox, ruleDate, type AdventDay, type Locale, type Text } from "./catalog";
import type { AdventPerk } from "./pricing";
import { getDict } from "@/i18n";

const names = (ids: readonly string[]) => ids.map((id) => getBox(id)?.name ?? id).join(", ");

/** "18:00" from "2026-12-10T18:00". */
const hm = (t: string) => t.slice(11, 16);
/** "21.12" from "2026-12-21T…". */
const dm = (t: string) => `${Number(t.slice(8, 10))}.${t.slice(5, 7)}`;

const ordinalEn = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
const ordinalRo = (n: number) => (n === 1 ? "primul" : `al ${n}-lea`);

const INSTAGRAM = SITE.social.find((s) => s.id === "instagram")!;

/** Short text for the box stickers and the calendar: "−20%", "499 MDL", "livrare gratuită". */
export function adventSticker(d: AdventDay): Text {
  const x = d.discount;
  if (x) {
    switch (x.type) {
      case "percent":
      case "new_customer":
        return { ro: `−${x.percent}%`, en: `−${x.percent}%` };
      case "fixed_price":
        return { ro: `${x.price} MDL`, en: `${x.price} MDL` };
      case "nth_item_percent":
        return { ro: `${ordinalRo(x.n)} −${x.percent}%`, en: `${ordinalEn(x.n)} −${x.percent}%` };
      case "bundle_percent":
        return { ro: `${x.minBoxes}+ boxuri −${x.percent}%`, en: `${x.minBoxes}+ boxes −${x.percent}%` };
      case "promo_code":
        return { ro: `cod −${x.percent}%`, en: `code −${x.percent}%` };
      case "referral_pair":
        return { ro: `în pereche −${x.percent}%`, en: `pair −${x.percent}%` };
    }
  }
  if (d.product) {
    const box = getBox(d.product);
    return { ro: `${box?.price ?? ""} MDL`, en: `${box?.price ?? ""} MDL` };
  }
  if (d.freeDelivery) return { ro: "livrare gratuită", en: "free delivery" };
  if (d.gift) return { ro: "cadou în plus", en: "free extra" };
  if (d.voucher) return { ro: `cod −${d.voucher.percent}% cadou`, en: `−${d.voucher.percent}% code` };
  if (d.instagramOnly) return { ro: "giveaway", en: "giveaway" };
  return { ro: "Advent", en: "Advent" };
}

/** One sentence per condition or extra, in the order a customer needs them. */
export function adventDetails(d: AdventDay): Text[] {
  const out: Text[] = [];
  const add = (ro: string, en: string) => out.push({ ro, en });

  if (d.instagramOnly) {
    add(
      `Azi nu avem ofertă pe site: te așteptăm la giveaway-ul de pe Instagram, ${INSTAGRAM.handle}.`,
      `No offer on the site today: join the giveaway on Instagram, ${INSTAGRAM.handle}.`,
    );
    return out;
  }

  if (d.product) {
    const box = getBox(d.product);
    if (box) {
      const choices = names(box.mystery?.choices ?? []);
      add(
        `${box.name}: unul dintre boxurile ${choices}, ales de noi, la ${box.price} MDL. Se poate comanda doar azi.`,
        `${box.name}: one of ${choices}, picked by us, for ${box.price} MDL. It can be ordered today only.`,
      );
    }
  }

  const x = d.discount;
  if (x) {
    switch (x.type) {
      case "nth_item_percent":
        add(
          `${ordinalRo(x.n)[0].toUpperCase()}${ordinalRo(x.n).slice(1)} box din ofertă din coș (cel mai ieftin dintre ele) costă cu ${x.percent}% mai puțin; un box pe comandă.`,
          `The ${ordinalEn(x.n)} featured box in your cart (the cheapest of them) is ${x.percent}% off; one box per order.`,
        );
        break;
      case "bundle_percent":
        add(
          `−${x.percent}% la fiecare box din ofertă, când ai în coș cel puțin ${x.minBoxes}.`,
          `−${x.percent}% on every featured box when your cart has at least ${x.minBoxes}.`,
        );
        break;
      case "fixed_price":
        add(`Fiecare box din ofertă costă ${x.price} MDL.`, `Every featured box costs ${x.price} MDL.`);
        break;
      case "promo_code":
        add(
          `−${x.percent}% cu un cod Advent primit de la noi, scris la comandă; codul merge doar azi${x.maxUses ? `, pentru primele ${x.maxUses} comenzi` : ""}.`,
          `−${x.percent}% with an Advent code from us, entered at checkout; the code works today only${x.maxUses ? `, for the first ${x.maxUses} orders` : ""}.`,
        );
        break;
      case "referral_pair":
        add(
          `Comandați amândoi azi și scrieți fiecare la comandă emailul sau telefonul celuilalt. După ce verificăm perechea, fiecare primește −${x.percent}%.`,
          `Both of you order today and each writes the other's email or phone at checkout. Once we check the pair, each of you gets −${x.percent}%.`,
        );
        break;
      case "new_customer":
        add(
          `−${x.percent}% doar la prima ta comandă GiftMe (după email și telefon).`,
          `−${x.percent}% on your first GiftMe order only (by email and phone).`,
        );
        break;
      case "percent":
        break;
    }
  }

  if (d.boxIds === "all") add("La orice comandă.", "On any order.");
  else if (d.boxIds.length > 1 || d.discount?.type === "promo_code") add(`Boxurile din ofertă: ${names(d.boxIds)}.`, `Featured boxes: ${names(d.boxIds)}.`);
  if (d.requiresBox) {
    const box = getBox(d.requiresBox)?.name ?? d.requiresBox;
    add(`Doar dacă în coș e și un ${box}.`, `Only if your cart also has a ${box}.`);
  }
  if (d.requiresOtherBox) add("Doar dacă în coș mai e și un alt box.", "Only if your cart has another box too.");
  if (d.minBoxes && d.discount?.type !== "bundle_percent") {
    add(`De la ${d.minBoxes} boxuri din ofertă în aceeași comandă.`, `From ${d.minBoxes} featured boxes in one order.`);
  }
  if (d.firstOrders) add(`Doar pentru primele ${d.firstOrders} comenzi ale zilei.`, `Only for the first ${d.firstOrders} orders of the day.`);

  if (d.freeDelivery) {
    add("Livrare gratuită în Chișinău.", "Free delivery in Chișinău.");
    if (d.freeDelivery.secondAddress) {
      add(
        "Poți trimite unul dintre boxuri la o a doua adresă din Chișinău, tot gratuit.",
        "You can send one of the boxes to a second address in Chișinău, also free.",
      );
    }
  }
  if (d.gift) {
    add(`Primești în plus: ${d.gift.text.ro}.`, `You also get: ${d.gift.text.en}.`);
    const f = d.gift.fields ?? [];
    if (f.includes("childName")) add("La comandă ne scrii numele copilului.", "At checkout, tell us the child's name.");
    if (f.includes("editionNumber") || f.includes("engravingNames")) {
      add(
        "La comandă alegi numărul dorit (dintre cele libere) și scrii numele de gravat.",
        "At checkout you pick the number you want (from those still free) and write the names to engrave.",
      );
    }
  }
  if (d.voucher) {
    const v = d.voucher;
    const on = names(v.boxIds);
    if (v.deliveryFrom && v.deliveryUntil) {
      add(
        `După comandă primești pe email un cod de −${v.percent}% la ${on}, pentru livrări între ${ruleDate(v.deliveryFrom, "ro")} și ${ruleDate(v.deliveryUntil, "ro")}.`,
        `After your order you get a −${v.percent}% code by email for ${on}, for deliveries from ${ruleDate(v.deliveryFrom, "en")} to ${ruleDate(v.deliveryUntil, "en")}.`,
      );
    } else {
      add(
        `După comandă primești pe email un cod de −${v.percent}% la ${on}, valabil între ${ruleDate(v.validFrom, "ro")} și ${ruleDate(v.validUntil, "ro")}.`,
        `After your order you get a −${v.percent}% code by email for ${on}, valid from ${ruleDate(v.validFrom, "en")} to ${ruleDate(v.validUntil, "en")}.`,
      );
    }
    if (d.boxIds !== "all") add("Codul se dă la comenzile cu un box din ofertă.", "The code comes with orders that include a featured box.");
  }
  if (d.deliveryDate) {
    add(
      `Livrare doar pe ${ruleDate(d.deliveryDate, "ro")}, pentru comenzile cu ${names(d.boxIds === "all" ? [] : d.boxIds)}.`,
      `Delivered on ${ruleDate(d.deliveryDate, "en")} only, for orders with ${names(d.boxIds === "all" ? [] : d.boxIds)}.`,
    );
  }

  if (d.window) {
    const { from, until } = d.window;
    if (from.slice(0, 10) === until.slice(0, 10)) {
      add(`Doar între ${hm(from)} și ${hm(until)}, ora Chișinăului.`, `Only from ${hm(from)} to ${hm(until)}, Chișinău time.`);
    } else {
      add(
        `De pe ${dm(from)}, ora ${hm(from)}, până pe ${dm(until)}, ora ${hm(until)} (ora Chișinăului).`,
        `From ${dm(from)} at ${hm(from)} to ${dm(until)} at ${hm(until)} (Chișinău time).`,
      );
    }
  }
  return out;
}

/** One Advent extra in words (cart, checkout, order pages). */
export function perkText(p: AdventPerk, lang: Locale): string {
  const t = getDict(lang).shop;
  const d = (iso: string) => ruleDate(iso, lang);
  switch (p.kind) {
    case "gift":
      return `${t.perkGift} ${p.text[lang]}`;
    case "free_delivery":
      return `${t.perkFree}${p.secondAddress ? t.perkSecond : ""}`;
    case "voucher":
      return t.perkVoucher(
        p.percent,
        p.deliveryFrom && p.deliveryUntil ? t.perkVoucherDelivery(d(p.deliveryFrom), d(p.deliveryUntil)) : t.perkVoucherDates(d(p.validFrom), d(p.validUntil)),
      );
    case "delivery_date":
      return t.perkDate(d(p.deliveryDate));
    case "pair":
      return p.confirmed ? t.perkPairDone(p.percent) : t.perkPair(p.percent);
  }
}
