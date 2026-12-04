"use client";

import Link from "next/link";
import { editionOpenOn, getBox, type Locale } from "@/lib/catalog";
import { href } from "@/i18n";
import { BoxImage } from "../BoxImage";
import { useChisinauToday } from "../advent/useChisinauToday";
import { EditionStockLine } from "./EditionBits";
import { LIMITED_TEXT as T, accentStyle } from "./text";

// Home page banner for a new limited edition: "Nou · Ediție limitată 2027", the closed box and a
// link to its page. Shows until the edition's last day (Chișinău date, read in the browser so the
// page stays static), then disappears by itself. Sold out: it stays and says so.

export function LimitedBanner({ lang, boxId }: { lang: Locale; boxId: string }) {
  const today = useChisinauToday();
  const box = getBox(boxId);
  if (!box?.limited || today === null || !editionOpenOn(box, today)) return null;
  const path = href(lang, `/cutii/${box.slug}/`);

  return (
    <section aria-labelledby="limited-title" className="border-b border-black/10 bg-cream" style={accentStyle(box.accent)}>
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 md:grid-cols-[0.8fr_1.2fr] md:py-16">
        <Link href={path} className="block overflow-hidden rounded-3xl ring-1 ring-black/10" tabIndex={-1} aria-hidden="true">
          <BoxImage box={box} lang={lang} decorative sizes="(min-width: 768px) 420px, 92vw" className="aspect-[4/5] w-full" />
        </Link>
        <div>
          <p className="inline-block rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-ink">
            {T.bannerEyebrow[lang]}
          </p>
          <h2 id="limited-title" className="mt-4 text-[2.4rem] leading-[1.05] sm:text-5xl">
            {box.name}
          </h2>
          <p className="mt-4 max-w-[48ch] text-lg leading-relaxed">{box.tagline[lang]}</p>
          <EditionStockLine boxId={box.id} lang={lang} className="mt-4 text-base" />
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href={path} className="btn btn-accent">
              {T.bannerCta[lang]} <span aria-hidden="true">→</span>
            </Link>
            <p className="font-display text-2xl font-black">{box.price} MDL</p>
          </div>
          <p className="mt-4 text-sm text-muted">{T.until(lang, box)}</p>
        </div>
      </div>
    </section>
  );
}
