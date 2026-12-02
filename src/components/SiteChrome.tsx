import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/lib/catalog";
import { SITE } from "@/lib/catalog";
import { getDict, href } from "@/i18n";
import { CartLink } from "./shop/CartBits";
import { MobileMenu } from "./MobileMenu";
import { AdventAnnounce } from "./advent/AdventAnnounce";
import { Pine } from "./advent/AdventDecor";
import { Snowfall } from "./winter/Snowfall";
import { adventSchedule } from "@/lib/pricing";
import { WINTER_THEME } from "@/lib/season";

/** Top bar: in December, the Advent calendar link with today's offer (hidden the rest of the year). */
export function AnnounceBar({ lang }: { lang: Locale }) {
  return <AdventAnnounce lang={lang} schedule={adventSchedule()} />;
}

export function SiteHeader({ lang, altHref }: { lang: Locale; altHref: string }) {
  const t = getDict(lang).nav;
  const home = href(lang);
  const links = [
    { href: `${home}#cutii`, label: t.boxes },
    { href: href(lang, "/harta-emotiei/"), label: getDict(lang).harta.nav },
    { href: `${home}#cum-functioneaza`, label: t.how },
    { href: `${home}#oferte`, label: t.offers },
    { href: `${home}#intrebari`, label: t.faq },
    { href: `${home}#contact`, label: t.contact },
  ];
  const otherLang = lang === "ro" ? "en" : "ro";

  return (
    <header className="sticky top-0 z-40 border-b border-black/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href={home} className="shrink-0" aria-label={t.home}>
          <Image src="/img/logo-giftme.png" alt="" width={720} height={363} priority className="h-9 w-auto" sizes="80px" />
        </Link>

        <nav aria-label={lang === "ro" ? "Principal" : "Main"} className="hidden lg:block">
          <ul className="flex items-center gap-6 text-[0.95rem] font-medium">
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="hover:text-red">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <CartLink lang={lang} />
          <Link
            href={altHref}
            hrefLang={otherLang}
            lang={otherLang}
            className="rounded-full border border-black/20 px-3 py-1.5 text-sm font-semibold hover:border-ink"
          >
            {otherLang.toUpperCase()}
            <span className="sr-only"> – {t.switchTo}</span>
          </Link>

          <MobileMenu links={links} navLabel={lang === "ro" ? "Principal" : "Main"} openLabel={t.menu} closeLabel={t.close} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ lang }: { lang: Locale }) {
  const t = getDict(lang);
  return (
    <footer className={`bg-ink text-white ${WINTER_THEME ? "winter-footer" : ""}`}>
      {WINTER_THEME && (
        <div className="winter-ground" aria-hidden="true">
          <Snowfall count={18} seed={4} />
          <Pine className="winter-pine winter-pine--a" color="#b5121f" />
          <Pine className="winter-pine winter-pine--b" color="#8f0b17" />
          <Pine className="winter-pine winter-pine--c" color="#b5121f" />
          <svg className="winter-drift" viewBox="0 0 1440 60" preserveAspectRatio="none">
            <path d="M0 34C160 14 300 20 460 30S760 48 940 32 1260 12 1440 26V60H0Z" fill="#ffffff" opacity="0.14" />
            <path d="M0 46C200 30 400 36 600 46S920 58 1120 44 1340 34 1440 40V60H0Z" fill="#ffffff" opacity="0.92" />
          </svg>
        </div>
      )}
      {/* Extra bottom space on phones: the floating chat button must not cover the footer links. */}
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-24 pt-10 sm:px-6 sm:pb-10 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="hand text-3xl text-white">{SITE.slogan[lang]}</p>
          {WINTER_THEME && <p className="hand mt-1 text-xl text-[#ff8a92]">{t.footer.holidays}</p>}
          <p className="mt-2 text-sm text-muted-dark">
            © 2026 {SITE.legalName}. {t.footer.rights} {t.footer.practice}
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li>
            <Link href={href(lang, "/confidentialitate/")} className="hover:underline">
              {t.footer.privacy}
            </Link>
          </li>
          <li>
            <Link href={href(lang, "/termeni/")} className="hover:underline">
              {t.footer.terms}
            </Link>
          </li>
          <li>
            <a href="#top" className="hover:underline">
              {t.footer.top} ↑
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}

export function SkipLink({ lang }: { lang: Locale }) {
  return (
    <a
      href="#continut"
      className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
    >
      {getDict(lang).skip}
    </a>
  );
}

export const formatMDL = (n: number) => `${n} MDL`;
