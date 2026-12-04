"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect } from "react";
import { CHARITY, charityOpenOn, getBox, type Locale } from "@/lib/catalog";
import { href } from "@/i18n";
import { useCharityChoice } from "@/lib/cart";
import { BoxImage } from "../BoxImage";
import { useChisinauToday } from "../advent/useChisinauToday";

// Home page banner for "Box Caritabil" (GiftMe × CEEF). Shows only until CHARITY.endsOn (Chișinău
// date, read in the browser so the page stays static), then disappears by itself.

const EYEBROW = { ro: "Box Caritabil · Crăciun 2026", en: "Charity Box · Christmas 2026" };
const PARTNERS = { ro: "GiftMe în parteneriat cu CEEF", en: "GiftMe in partnership with CEEF" };
const PICK = { ro: "Alege boxul pe care vrei să-l donezi", en: "Pick the box you want to donate" };
const DONATE = { ro: "Donează acest box", en: "Donate this box" };
const DONATE_SHORT = { ro: "Donează", en: "Donate" };

/** Shareable links: giftme.site/#caritate (short), #box-caritabil, #box-caritabil-cutii (the boxes). */
const HASH_TARGETS: Record<string, string> = {
  "#caritate": "box-caritabil",
  "#box-caritabil": "box-caritabil",
  "#box-caritabil-cutii": "box-caritabil-cutii",
};

/** The banner appears only after hydration, too late for the browser's own jump to the #anchor,
 *  so scroll to it ourselves once it is on the page (and when the hash changes later). Content
 *  above it can still grow while images load, so the jump is repeated on window load, unless the
 *  visitor has started scrolling by then. The sticky header offset comes from scroll-padding-top. */
function useScrollToHash(visible: boolean) {
  useEffect(() => {
    if (!visible) return;
    let userMoved = false;
    const go = () => {
      const el = document.getElementById(HASH_TARGETS[window.location.hash] ?? "");
      if (!el || userMoved) return;
      el.scrollIntoView({ block: "start" });
    };
    const moved = () => (userMoved = true);
    const onHash = () => {
      userMoved = false;
      go();
    };
    const frame = window.requestAnimationFrame(go);
    window.addEventListener("load", go);
    window.addEventListener("hashchange", onHash);
    const inputs = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    inputs.forEach((e) => window.addEventListener(e, moved, { passive: true }));
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("load", go);
      window.removeEventListener("hashchange", onHash);
      inputs.forEach((e) => window.removeEventListener(e, moved));
    };
  }, [visible]);
}

export function CharityBanner({ lang }: { lang: Locale }) {
  const today = useChisinauToday();
  const charity = useCharityChoice();
  const visible = today !== null && charityOpenOn(today);
  useScrollToHash(visible);
  if (!visible) return null;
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

        <p id="box-caritabil-cutii" className="hand mt-14 text-center text-[1.9rem] leading-tight text-red sm:text-4xl">
          {PICK[lang]} <span aria-hidden="true" className="charity-bounce inline-block">↓</span>
        </p>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {boxes.map((box) => (
            <li key={box.id}>
              {/* Opens the box page with "Box Caritabil" already ticked (it can still be unticked there). */}
              <Link
                href={href(lang, `/cutii/${box.slug}/`)}
                onClick={() => charity.set(true)}
                aria-label={`${DONATE[lang]}: ${box.name}, ${box.price} MDL`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-black/10 transition hover:-translate-y-1 hover:shadow-lg hover:ring-2 hover:ring-red focus-visible:ring-2 focus-visible:ring-red"
              >
                <BoxImage box={box} lang={lang} decorative sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 46vw" className="aspect-[4/3] w-full" />
                <span className="flex flex-1 flex-col p-3">
                  <span className="block font-display text-base font-black leading-tight group-hover:text-red">{box.name}</span>
                  <span className="mb-3 mt-1 block text-sm text-muted">{box.price} MDL</span>
                  <span className="mt-auto flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-red px-3 text-sm font-semibold text-white transition group-hover:bg-red-dark">
                    <span aria-hidden="true">❤</span> {DONATE_SHORT[lang]} <span aria-hidden="true" className="transition group-hover:translate-x-0.5">→</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
