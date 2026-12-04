import type { CSSProperties } from "react";
import { ruleDate, type Box, type Locale } from "@/lib/catalog";

// Wording for numbered limited editions (BOX 2027 · AQUA EDITION). The last day comes from
// box.limited.ordersUntil, so a new edition only needs its catalog entry.

export const LIMITED_TEXT = {
  badge: { ro: "Ediție limitată", en: "Limited edition" },
  soldOut: { ro: "Sold out", en: "Sold out" },
  left: (lang: Locale, remaining: number, total: number) =>
    lang === "ro" ? `Ediție limitată · au mai rămas ${remaining} din ${total}` : `Limited edition · ${remaining} of ${total} left`,
  numbered: (lang: Locale, total: number) =>
    lang === "ro"
      ? `${total} de bucăți numerotate (Nr. 01/${total} … ${total}/${total}), numărul tău e tipărit pe capac.`
      : `${total} numbered boxes (Nr. 01/${total} … ${total}/${total}), your number is printed on the lid.`,
  until: (lang: Locale, box: Box) =>
    lang === "ro"
      ? `Comenzi până pe ${ruleDate(box.limited!.ordersUntil, lang)}, ora 23:59, sau până la epuizarea stocului.${box.limited!.deliverBy ? ` Livrare cel târziu pe ${ruleDate(box.limited!.deliverBy, lang)}.` : ""}`
      : `Orders until ${ruleDate(box.limited!.ordersUntil, lang)}, 23:59 (Chișinău time), or while stock lasts.${box.limited!.deliverBy ? ` Delivered by ${ruleDate(box.limited!.deliverBy, lang)} at the latest.` : ""}`,
  closed: (lang: Locale, box: Box) =>
    lang === "ro"
      ? `Comenzile pentru această ediție s-au încheiat pe ${ruleDate(box.limited!.ordersUntil, lang)}.`
      : `Orders for this edition closed on ${ruleDate(box.limited!.ordersUntil, lang)}.`,
  soldOutText: {
    ro: "Toate boxurile acestei ediții au fost comandate. Mulțumim!",
    en: "Every box of this edition has been ordered. Thank you!",
  },
  unknown: { ro: "Verificăm stocul…", en: "Checking stock…" },
  bannerEyebrow: { ro: "Nou · Ediție limitată 2027", en: "New · Limited edition 2027" },
  bannerCta: { ro: "Vezi boxul 2027", en: "See the 2027 box" },
} as const;

/** `style` that sets a box's accent colour (--accent) for .btn-accent and the edition badges. */
export const accentStyle = (accent?: string) => (accent ? ({ "--accent": accent } as CSSProperties) : undefined);
