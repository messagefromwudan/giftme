"use client";

import Image from "next/image";
import type { Locale } from "@/lib/catalog";
import type { AdventOffer } from "@/lib/pricing";
import { getDict } from "@/i18n";
import { useChisinauToday } from "./useChisinauToday";

// Advent hints next to a box, shown only on its own day (Chișinău date, read in the browser so the
// pages stay static). `offers` are this box's advent days, priced on the server by adventSchedule().

function useTodaysOffer(offers: AdventOffer[]) {
  const today = useChisinauToday();
  return today ? (offers.find((o) => o.date === today) ?? null) : null;
}

/** Box page, under the price: a small red cardboard ticket with the day's price. */
export function AdventBoxBadge({ lang, offers }: { lang: Locale; offers: AdventOffer[] }) {
  const offer = useTodaysOffer(offers);
  if (!offer) return null;
  const t = getDict(lang).advent;
  return (
    <div className="adv-ticket">
      <Image src="/img/funda.png" alt="" width={240} height={318} sizes="48px" className="adv-ticket-bow" />
      <p className="hand text-[1.55rem] leading-tight">{t.boxBadgeTitle}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="adv-ticket-sticker">
          <span className="sr-only">{t.stickerLabel(offer.percent)}</span>
          <span aria-hidden="true">−{offer.percent}%</span>
        </p>
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="sr-only">{t.newPrice}</span>
          <strong className="font-display text-4xl font-black leading-none">{offer.adventPrice} MDL</strong>
          <span className="sr-only">{t.oldPrice}</span>
          <s className="text-lg font-semibold text-white/85 decoration-2">{offer.price} MDL</s>
        </p>
      </div>
      <p className="mt-3 text-[0.95rem] font-medium">{t.boxBadgeNote}</p>
    </div>
  );
}

/** Catalog card: a small tilted sticker on today's advent box. */
export function AdventSticker({ lang, offers }: { lang: Locale; offers: AdventOffer[] }) {
  const offer = useTodaysOffer(offers);
  if (!offer) return null;
  const t = getDict(lang).advent;
  return (
    <p className="adv-card-sticker">
      <span className="sr-only">{t.stickerLabel2(offer.percent)}</span>
      <span aria-hidden="true">{t.sticker(offer.percent)}</span>
    </p>
  );
}
