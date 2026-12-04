"use client";

import Image from "next/image";
import Link from "next/link";
import { CHARITY, charityOpenOn, getBox, type Locale } from "@/lib/catalog";
import { href } from "@/i18n";
import { BoxImage } from "../BoxImage";
import { useChisinauToday } from "../advent/useChisinauToday";

// Home page banner for "Box Caritabil" (GiftMe × CEEF). Shows only until CHARITY.endsOn (Chișinău
// date, read in the browser so the page stays static), then disappears by itself.

const EYEBROW = { ro: "Box Caritabil · Crăciun 2026", en: "Charity Box · Christmas 2026" };
const PARTNERS = { ro: "GiftMe în parteneriat cu CEEF", en: "GiftMe in partnership with CEEF" };

export function CharityBanner({ lang }: { lang: Locale }) {
  const today = useChisinauToday();
  if (!today || !charityOpenOn(today)) return null;
  const t = CHARITY.text;
  const boxes = CHARITY.boxIds.map((id) => getBox(id)!);

  return (
    <section id="box-caritabil" aria-labelledby="charity-title" className="border-b border-black/10 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
        <div className="grid items-center gap-10 md:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="eyebrow">{EYEBROW[lang]}</p>
            <h2 id="charity-title" className="mt-3 text-[2.4rem] sm:text-5xl">
              {t.bannerTitle[lang]}
              <span className="hand mt-2 block -rotate-2 text-[1.15em] leading-none text-red">{t.bannerAccent[lang]}</span>
            </h2>
            <p className="mt-6 max-w-[52ch] text-lg leading-relaxed">{t.bannerText[lang]}</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <a href="#box-caritabil-cutii" className="btn btn-primary">
                {t.bannerCta[lang]} <span aria-hidden="true">❤</span>
              </a>
              <p className="text-sm font-medium text-muted">{t.until[lang]}</p>
            </div>
          </div>

          <figure className="rounded-3xl bg-cream p-6 text-center ring-1 ring-black/10 sm:p-8">
            <div className="flex items-center justify-center gap-4 sm:gap-6">
              <Image src="/img/logo-giftme.png" alt="GiftMe!" width={720} height={363} sizes="140px" className="h-12 w-auto sm:h-16" />
              <span aria-hidden="true" className="font-display text-3xl font-black text-red sm:text-4xl">
                ×
              </span>
              <Image
                src={CHARITY.partner.logo.src}
                alt={CHARITY.partner.logo.alt[lang]}
                width={CHARITY.partner.logo.width}
                height={CHARITY.partner.logo.height}
                sizes="160px"
                className="h-14 w-auto sm:h-[4.5rem]"
              />
            </div>
            <figcaption className="mt-5 text-sm leading-relaxed text-muted">
              {PARTNERS[lang]}
              <span className="block font-medium text-ink">{CHARITY.partner.name}</span>
              «{CHARITY.campaign}»
            </figcaption>
          </figure>
        </div>

        <ul id="box-caritabil-cutii" className="mt-12 grid scroll-mt-24 grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {boxes.map((box) => (
            <li key={box.id}>
              <Link
                href={href(lang, `/cutii/${box.slug}/`)}
                className="group block h-full overflow-hidden rounded-2xl bg-white ring-1 ring-black/10 transition hover:ring-red"
              >
                <BoxImage box={box} lang={lang} decorative sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 46vw" className="aspect-[4/3] w-full" />
                <span className="block p-3">
                  <span className="block font-display text-base font-black leading-tight group-hover:text-red">{box.name}</span>
                  <span className="mt-1 block text-sm text-muted">{box.price} MDL</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
