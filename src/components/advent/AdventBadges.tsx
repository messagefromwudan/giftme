"use client";

import Image from "next/image";
import type { Locale } from "@/lib/catalog";
import { adventOffersAt, type AdventOffer } from "@/lib/pricing";
import { getDict } from "@/i18n";
import { useChisinauNow } from "./useChisinauToday";

// Advent hints next to a box, shown only while its offer runs (Chișinău time, read in the browser so
// the pages stay static). `offers` are this box's advent days, from adventSchedule() on the server.

function useRunningOffer(offers: AdventOffer[]) {
  const now = useChisinauNow();
  return now ? (adventOffersAt(offers, now).at(-1) ?? null) : null;
}

/** Box page, under the price: a small red cardboard ticket with the day's offer. */
export function AdventBoxBadge({ lang, offers, boxId }: { lang: Locale; offers: AdventOffer[]; boxId: string }) {
  const offer = useRunningOffer(offers);
  if (!offer) return null;
  const t = getDict(lang).advent;
  const box = offer.boxes.find((b) => b.id === boxId);
  const details = offer.details.slice(0, 3);
  return (
    <div className="adv-ticket">
      <Image src="/img/funda.png" alt="" width={240} height={318} sizes="48px" className="adv-ticket-bow" />
      <p className="hand text-[1.55rem] leading-tight">{t.boxBadgeTitle}</p>
      <p className="mt-1 font-display text-xl font-black leading-snug">{offer.title[lang]}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="adv-ticket-sticker">
          <span className="sr-only">{t.stickerLabel(offer.sticker[lang])}</span>
          <span aria-hidden="true">{offer.sticker[lang]}</span>
        </p>
        {box?.offerPrice != null && box.offerPrice < box.price && (
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="sr-only">{t.newPrice}</span>
            <strong className="font-display text-4xl font-black leading-none">{box.offerPrice} MDL</strong>
            <span className="sr-only">{t.oldPrice}</span>
            <s className="text-lg font-semibold text-white/85 decoration-2">{box.price} MDL</s>
          </p>
        )}
      </div>
      {details.length > 0 && (
        <ul className="mt-3 space-y-1 text-[0.95rem]">
          {details.map((d) => (
            <li key={d.ro}>{d[lang]}</li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[0.95rem] font-medium">{t.boxBadgeNote}</p>
    </div>
  );
}

/** Catalog card: a small tilted sticker on the day's boxes. */
export function AdventSticker({ lang, offers }: { lang: Locale; offers: AdventOffer[] }) {
  const offer = useRunningOffer(offers);
  if (!offer) return null;
  const t = getDict(lang).advent;
  return (
    <p className="adv-card-sticker">
      <span className="sr-only">{t.stickerLabel2(offer.title[lang])}</span>
      <span aria-hidden="true">{t.sticker(offer.sticker[lang])}</span>
    </p>
  );
}
