import { editionOpenOn, type Box } from "@/lib/catalog";

// What the site shows for a limited-edition box, from today's Chișinău date (null before
// hydration) and the live stock (null while loading). Pure, so it is unit-tested.

export type EditionView =
  | { state: "open"; remaining: number | null; total: number | null }
  | { state: "loading" | "unknown" | "closed"; remaining: null; total: number }
  | { state: "soldout"; remaining: 0; total: number };

export function editionView(
  box: Box,
  today: string | null,
  stock: { total: number; remaining: number } | null,
  failed = false,
): EditionView {
  if (!box.limited) return { state: "open", remaining: null, total: null };
  if (today !== null && !editionOpenOn(box, today)) return { state: "closed", remaining: null, total: box.limited.total };
  if (today === null || (!stock && !failed)) return { state: "loading", remaining: null, total: box.limited.total };
  if (!stock) return { state: "unknown", remaining: null, total: box.limited.total };
  if (stock.remaining <= 0) return { state: "soldout", remaining: 0, total: stock.total };
  return { state: "open", remaining: stock.remaining, total: stock.total };
}

/** The "Adaugă în coș" button shows only while the edition is open and has stock left. */
export const canOrder = (v: EditionView) => v.state === "open";
