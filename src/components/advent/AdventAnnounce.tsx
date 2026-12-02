"use client";

import { adventDayNumber, type Locale } from "@/lib/catalog";
import type { AdventOffer } from "@/lib/pricing";
import { getDict, href } from "@/i18n";
import { useChisinauToday } from "./useChisinauToday";

// Top bar in December: links to the Advent calendar on the home page and names today's offer.
// Prerendered with the general line (the server doesn't know the date); the browser fills in
// today's offer, and hides the bar outside December (Chișinău date).

export function AdventAnnounce({ lang, schedule }: { lang: Locale; schedule: AdventOffer[] }) {
  const today = useChisinauToday();
  if (today !== null && adventDayNumber(today) === null) return null;
  const t = getDict(lang).announce;
  const offer = today ? schedule.find((o) => o.date === today) : undefined;
  const text = today === null ? t.generic : offer ? t.offer(offer.boxName, offer.percent, offer.adventPrice) : t.soon;
  return (
    <a
      href={`${href(lang)}#advent`}
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-red px-4 py-2 text-center text-sm text-white"
    >
      <span className="hand text-xl leading-none">{t.badge}</span>
      <span>{text}</span>
      <span className="font-semibold underline underline-offset-4">
        {t.cta} <span aria-hidden="true">→</span>
      </span>
    </a>
  );
}
