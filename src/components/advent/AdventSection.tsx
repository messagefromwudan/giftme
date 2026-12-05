"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SITE, adventDayNumber, getBox, type Locale } from "@/lib/catalog";
import type { AdventOffer } from "@/lib/pricing";
import { getDict, href } from "@/i18n";
import { BoxImage } from "../BoxImage";
import { AddToCart } from "../shop/CartBits";
import { SocialIcon } from "../SocialIcon";
import { AdventDecor } from "./AdventDecor";
import { useChisinauToday } from "./useChisinauToday";

// The GiftMe December Advent calendar on the home page, styled like our Instagram posts: a red
// cardboard calendar with die-cut doors. Today's door swings open in 3D the first time the
// section comes into view. Renders only from 1 to 31 December (Chișinău date), in the browser.
// Prices and texts come from adventSchedule() on the server, the same rules the cart applies.

/** Visual position of each day on the wall, scattered like a real advent calendar.
 *  The DOM (and screen-reader) order stays 1…31. */
const VISUAL_ORDER = [
  9, 5, 16, 1, 13, 24, 20, 3, 11, 27, 7, 18, 2, 30, 14, 22, 6, 25, 10, 29, 4, 17, 12, 31, 19, 8, 26, 15, 21, 28, 23,
];
/** Bigger doors, two cells wide. 31 + 4 = 35 cells: 7 full rows of 5 (phone), 5 of 7 (wider). */
const WIDE = new Set([6, 24, 25, 31]);

const INSTAGRAM = SITE.social.find((s) => s.id === "instagram")!;

export function AdventSection({ lang, schedule }: { lang: Locale; schedule: AdventOffer[] }) {
  const today = useChisinauToday();
  const day = adventDayNumber(today);
  if (day === null) return null;
  const t = getDict(lang).advent;
  const offer = schedule.find((o) => o.date === today) ?? null;

  return (
    <section id="advent" aria-labelledby="advent-title" className="advent">
      <AdventDecor />
      <div className="relative mx-auto max-w-6xl px-4 pb-44 pt-24 sm:px-6 md:pb-48 md:pt-28">
        <header className="mx-auto max-w-2xl text-center">
          <div className="adv-plate" aria-hidden="true">
            <Image src="/img/logo-giftme.png" alt="" width={720} height={363} sizes="120px" className="h-12 w-auto" />
            <span className="hand text-[1.6rem] leading-none text-red-dark">{t.slogan}</span>
          </div>
          <h2 id="advent-title" className="mt-7 text-[2.35rem] sm:text-5xl">
            {t.title}
            <span className="hand mt-2 block -rotate-2 text-[1.05em] leading-none text-balance sm:text-[1.15em]">{t.accent}</span>
          </h2>
          <p className="mx-auto mt-5 max-w-[54ch] text-lg leading-relaxed">{t.copy}</p>
        </header>

        <div className="mt-14 grid items-start gap-20 md:mt-16 min-[72rem]:grid-cols-2 min-[72rem]:items-stretch min-[72rem]:gap-14">
          <TodayDoor key={today} lang={lang} day={day} offer={offer} />
          <DoorWall lang={lang} day={day} hasOffer={offer !== null} />
        </div>
      </div>
    </section>
  );
}

/** Today's big door: open on the day's offer, or closed with "opens soon" when no day is listed. */
function TodayDoor({ lang, day, offer }: { lang: Locale; day: number; offer: AdventOffer | null }) {
  const t = getDict(lang).advent;
  const stage = useRef<HTMLDivElement>(null);
  // Only ever rendered in the browser (the server snapshot of today is null), so window is defined.
  const [open, setOpen] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const el = stage.current;
    if (!offer || open || !el) return;
    let timer = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        timer = window.setTimeout(() => setOpen(true), 300);
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [offer, open]);

  if (!offer) {
    return (
      <div id="advent-azi" className="adv-stage adv-stage--closed">
        <div className="adv-frame">
          <div role="img" aria-label={t.doorTodaySoon(day)} className="adv-face adv-face--big">
            <DoorFace lang={lang} day={day} />
          </div>
        </div>
        <div className="adv-soon">
          <p className="hand text-[1.9rem] leading-tight text-ink">{t.soonTitle}</p>
          <p className="mt-2 text-muted">
            {t.soonCopy}{" "}
            <a
              href={INSTAGRAM.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-red-dark underline underline-offset-4"
            >
              <SocialIcon id="instagram" />
              {INSTAGRAM.handle}
            </a>
          </p>
        </div>
      </div>
    );
  }

  // One box (with its photo and price) or several (small cards), or any box / Instagram only.
  const single = offer.boxes.length === 1 ? offer.boxes[0] : null;
  const box = single ? getBox(single.id)! : null;
  const showPrice = single?.offerPrice != null && single.offerPrice < single.price;
  // With the small cards on the door, the line naming the same boxes would only repeat them.
  const cards = !single && offer.boxes.length > 1;
  const details = cards ? offer.details.filter((d) => !d.ro.startsWith("Boxurile din ofertă:")) : offer.details;
  return (
    // Keyboard users reaching the offer before the animation open the door at once.
    <div id="advent-azi" ref={stage} className="adv-stage" data-open={open} onFocus={() => setOpen(true)}>
      <div className="adv-frame">
        <div className="adv-box">
          <div className="adv-back">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
              <p className="hand text-[1.9rem] leading-none text-white">{t.offerOfDay}</p>
              <p className="adv-pill">{t.onlyToday(day)}</p>
            </div>
            {box && single && (
              <div className="relative mt-4">
                <BoxImage
                  box={box}
                  lang={lang}
                  sizes="(min-width: 1152px) 420px, 520px"
                  className="aspect-[16/10] w-full rounded-2xl ring-2 ring-white/10 min-[72rem]:aspect-[2/1]"
                />
                <Image src="/img/funda.png" alt="" width={240} height={318} sizes="64px" className="adv-bow" />
                <p className="adv-sticker">
                  <span className="sr-only">{t.stickerLabel(offer.sticker[lang])}</span>
                  <span aria-hidden="true">{offer.sticker[lang]}</span>
                </p>
              </div>
            )}
            <h3 className={`text-[1.55rem] leading-tight text-balance text-white sm:text-[1.8rem] ${box ? "mt-4" : "mt-3"}`}>
              {offer.title[lang]}
            </h3>
            {single && (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-display text-lg font-bold text-white/85">{single.name}</span>
                {showPrice ? (
                  <>
                    <span className="sr-only">{t.oldPrice}</span>
                    <s className="font-display text-xl font-bold text-[#a8a8a8] decoration-2">{single.price} MDL</s>
                    <span className="sr-only">{t.newPrice}</span>
                    <strong className="font-display text-[2.4rem] font-black leading-none text-white sm:text-[2.7rem]">
                      {single.offerPrice} MDL
                    </strong>
                  </>
                ) : (
                  <strong className="font-display text-2xl font-black text-white">{single.price} MDL</strong>
                )}
              </p>
            )}
            {cards && (
              <ul className="mt-3 grid grid-cols-3 gap-2">
                {offer.boxes.map((b) => {
                  const bx = getBox(b.id)!;
                  return (
                    <li key={b.id}>
                      <Link
                        href={href(lang, `/cutii/${b.slug}/`)}
                        className="block rounded-xl bg-white/5 p-1 text-white ring-1 ring-white/10 hover:bg-white/10"
                      >
                        <BoxImage box={bx} lang={lang} decorative sizes="120px" className="aspect-[16/10] w-full rounded-lg" />
                        <span className="mt-1 block truncate px-0.5 text-[0.68rem] font-semibold leading-tight">
                          {b.name.replace(/^BOX /, "")}
                        </span>
                        {b.offerPrice != null && b.offerPrice < b.price ? (
                          <span className="block px-0.5 text-xs">
                            <s className="text-white/60">{b.price}</s> <strong>{b.offerPrice} MDL</strong>
                          </span>
                        ) : (
                          <span className="block px-0.5 text-xs text-white/80">{b.price} MDL</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {details.length > 0 && (
              <ul className="mt-3 space-y-1 text-[0.9rem] leading-snug text-white/90">
                {details.map((d) => (
                  <li key={d.ro} className="flex gap-2">
                    <span aria-hidden="true" className="text-[#ff8a92]">
                      ✦
                    </span>
                    <span>{d[lang]}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto flex flex-wrap items-center gap-3 pt-5 text-white">
              {offer.instagramOnly ? (
                <a href={INSTAGRAM.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                  <SocialIcon id="instagram" /> {t.instagramCta} {INSTAGRAM.handle}
                </a>
              ) : single ? (
                <>
                  <AddToCart boxId={single.id} lang={lang} />
                  <Link href={href(lang, `/cutii/${single.slug}/`)} className="btn btn-ghost-dark">
                    {t.seeBox} <span aria-hidden="true">→</span>
                  </Link>
                </>
              ) : (
                <a href="#cutii" className="btn btn-ghost-dark">
                  {offer.anyBox ? t.anyBox : t.seeBoxes} <span aria-hidden="true">↓</span>
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="adv-leaf-shadow" aria-hidden="true" />
        <div className="adv-leaf" aria-hidden="true">
          <div className="adv-leaf-front adv-face adv-face--big">
            <DoorFace lang={lang} day={day} />
          </div>
          <div className="adv-leaf-back" />
          <div className="adv-leaf-edge" />
        </div>
      </div>
    </div>
  );
}

/** The front of a big cardboard door: bow, day number, DECEMBRIE. Decorative. */
function DoorFace({ lang, day }: { lang: Locale; day: number }) {
  const t = getDict(lang).advent;
  return (
    <>
      <span className="adv-notch" aria-hidden="true" />
      <span aria-hidden="true" className="adv-face-inner">
        <Image src="/img/funda.png" alt="" width={240} height={318} sizes="120px" className="adv-face-bow" />
        <span className="adv-face-num">{day}</span>
        <span className="adv-face-month">{t.month}</span>
      </span>
    </>
  );
}

/** All 31 doors: past ones opened and empty, today's highlighted, future ones closed. */
function DoorWall({ lang, day, hasOffer }: { lang: Locale; day: number; hasOffer: boolean }) {
  const t = getDict(lang).advent;
  return (
    // Next to a taller door, "tomorrow" moves to the bottom so both columns end on the same line.
    <div className="min-[72rem]:flex min-[72rem]:flex-col min-[72rem]:justify-between">
      <div>
        <h3 className="text-2xl sm:text-3xl">{t.wallTitle}</h3>
        <ol className="adv-wall mt-5">
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <li key={d} style={{ order: VISUAL_ORDER.indexOf(d) }} className={WIDE.has(d) ? "adv-wide" : undefined}>
              {d < day ? (
                <div role="img" aria-label={t.doorPast(d)} className="adv-mini adv-mini--past">
                  <span aria-hidden="true" className="adv-mini-num">
                    {d}
                  </span>
                  <span aria-hidden="true" className="adv-mini-leaf" />
                </div>
              ) : d === day ? (
                <a
                  href="#advent-azi"
                  aria-label={hasOffer ? t.doorToday(d) : t.doorTodaySoon(d)}
                  className="adv-mini adv-mini--today adv-face"
                >
                  <span aria-hidden="true" className="adv-notch" />
                  <Image src="/img/funda.png" alt="" width={240} height={318} sizes="40px" className="adv-mini-bow" />
                  <span aria-hidden="true" className="adv-mini-num">
                    {d}
                  </span>
                  <span aria-hidden="true" className="adv-mini-tag">
                    {t.today}
                  </span>
                </a>
              ) : (
                <div role="img" aria-label={t.doorFuture(d)} className="adv-mini adv-face">
                  <span aria-hidden="true" className="adv-notch" />
                  <span aria-hidden="true" className="adv-mini-num">
                    {d}
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
      <div className="adv-next">
        {day < 31 && (
          <span aria-hidden="true" className="adv-next-tile">
            {day + 1}
          </span>
        )}
        <p>
          <span className="hand block text-[1.6rem] leading-tight sm:text-[1.75rem]">{day < 31 ? t.tomorrow(day + 1) : t.lastDoor}</span>
          {day < 31 && <span className="text-[0.95rem] text-muted">{t.wallNote}</span>}
        </p>
        <Image src="/img/gifty-hero.svg" alt="" width={360} height={440} unoptimized className="adv-next-gifty" />
      </div>
    </div>
  );
}
