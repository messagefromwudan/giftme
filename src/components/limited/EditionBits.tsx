"use client";

import { getBox, type Locale } from "@/lib/catalog";
import { AddToCart } from "../shop/CartBits";
import { LIMITED_TEXT as T, accentStyle } from "./text";
import { canOrder } from "./state";
import { useEdition } from "./useEditionStock";

/** Small pill in the box's accent colour: "Ediție limitată", or "Sold out" once nothing is left. */
export function EditionPill({ boxId, lang, className = "" }: { boxId: string; lang: Locale; className?: string }) {
  const box = getBox(boxId);
  const e = useEdition(boxId);
  if (!box?.limited) return null;
  const out = e.state === "soldout";
  return (
    <span
      style={accentStyle(box.accent)}
      className={`inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${out ? "bg-ink text-white" : "bg-[var(--accent)] text-ink"} ${className}`}
    >
      {out ? T.soldOut[lang] : T.badge[lang]}
    </span>
  );
}

/** One line of stock: "Ediție limitată · au mai rămas 12 din 50", "Sold out", or the closing note. */
export function EditionStockLine({ boxId, lang, className = "" }: { boxId: string; lang: Locale; className?: string }) {
  const box = getBox(boxId);
  const e = useEdition(boxId);
  if (!box?.limited) return null;
  const text =
    e.state === "open"
      ? T.left(lang, e.remaining ?? 0, e.total ?? box.limited.total)
      : e.state === "soldout"
        ? `${T.soldOut[lang]} · ${T.soldOutText[lang]}`
        : e.state === "closed"
          ? T.closed(lang, box)
          : e.state === "unknown"
            ? T.badge[lang]
            : " ";
  return (
    <p role="status" className={`text-sm font-semibold ${className}`}>
      {text}
    </p>
  );
}

/**
 * Box page of a limited edition: the stock, then "Adaugă în coș" in the box's accent colour while
 * it can be ordered. Sold out or past the last day: no button. The server refuses the order anyway.
 */
export function EditionOrder({ boxId, lang }: { boxId: string; lang: Locale }) {
  const box = getBox(boxId);
  const e = useEdition(boxId);
  if (!box?.limited) return <AddToCart boxId={boxId} lang={lang} />;
  return (
    <div style={accentStyle(box.accent)} className="space-y-3 rounded-3xl p-5 ring-2 ring-[var(--accent)]">
      <EditionStockLine boxId={boxId} lang={lang} className="text-base" />
      {canOrder(e) && <AddToCart boxId={boxId} lang={lang} accent />}
      {/* Keeps the space of the button while the stock loads, so the page doesn't jump. */}
      {e.state === "loading" && <div aria-hidden="true" className="h-12" />}
      {e.state !== "closed" && e.state !== "soldout" && <p className="text-sm text-muted">{T.until(lang, box)}</p>}
      <p className="text-sm text-muted">{T.numbered(lang, box.limited.total)}</p>
    </div>
  );
}
