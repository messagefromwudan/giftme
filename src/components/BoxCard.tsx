import Link from "next/link";
import type { Box, Locale } from "@/lib/catalog";
import type { AdventOffer } from "@/lib/pricing";
import { AdventSticker } from "./advent/AdventBadges";
import { getDict, href } from "@/i18n";
import { BoxImage } from "./BoxImage";
import { formatMDL } from "./SiteChrome";
import { EditionPill, EditionStockLine } from "./limited/EditionBits";
import { accentStyle } from "./limited/text";

export function BoxCard({ box, lang, advent = [] }: { box: Box; lang: Locale; advent?: AdventOffer[] }) {
  const t = getDict(lang).boxes;
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-black/10 transition hover:-translate-y-1 hover:shadow-xl">
      <BoxImage
        box={box}
        lang={lang}
        sizes="(min-width: 1152px) 368px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 92vw"
        className="aspect-[4/3] w-full"
      />
      {advent.length > 0 && <AdventSticker lang={lang} offers={advent} />}
      {box.limited && (
        <span className="absolute left-4 top-4">
          <EditionPill boxId={box.id} lang={lang} className="shadow-sm" />
        </span>
      )}
      <div className="flex flex-1 flex-col gap-2 p-5" style={accentStyle(box.accent)}>
        <p className="text-xs font-semibold tracking-widest text-muted">{box.id}</p>
        <h3 className="text-2xl">
          <Link href={href(lang, `/cutii/${box.slug}/`)} className="after:absolute after:inset-0">
            {box.name}
          </Link>
        </h3>
        <p className="text-[0.95rem] leading-relaxed text-muted">{box.tagline[lang]}</p>
        {box.limited && <EditionStockLine boxId={box.id} lang={lang} />}
        <div className="mt-auto flex items-end justify-between gap-3 pt-3">
          {box.custom ? (
            <p>
              <span className="block font-display text-xl font-black">{t.customPrice}</span>
              <span className="text-xs text-muted">{t.customNote}</span>
            </p>
          ) : (
            <p className="font-display text-2xl font-black">{formatMDL(box.price)}</p>
          )}
          <span aria-hidden="true" className="whitespace-nowrap text-sm font-semibold text-red group-hover:underline">
            {t.details} →
          </span>
        </div>
      </div>
    </li>
  );
}
