"use client";

import { CHARITY, getBox, type Locale } from "@/lib/catalog";
import { useCharity } from "./useCharity";

const ELIGIBLE_NAMES = CHARITY.boxIds.map((id) => getBox(id)!.name).join(", ");

const HINT = {
  mixed: {
    ro: `Box Caritabil se poate bifa doar când toate cutiile din coș sunt dintre: ${ELIGIBLE_NAMES}. Celelalte cutii comandă-le separat.`,
    en: `Charity Box can be ticked only when every box in the cart is one of: ${ELIGIBLE_NAMES}. Order the other boxes separately.`,
  },
  whole: {
    ro: "Se aplică întregii comenzi: toate cutiile din coș se donează.",
    en: "It applies to the whole order: every box in the cart is donated.",
  },
};

/**
 * The "Box Caritabil ❤" checkbox. On a box page pass that box; in the cart and at checkout pass
 * every box in the cart. Renders nothing for other boxes and after CHARITY.endsOn.
 */
export function CharityOption({
  lang,
  boxIds,
  where,
}: {
  lang: Locale;
  boxIds: string[];
  where: "box" | "cart";
}) {
  const c = useCharity(boxIds);
  if (!c.offered) return null;
  const disabled = !c.allowed;
  const checked = c.on && c.allowed;
  return (
    <div className={`rounded-2xl border-2 p-4 ${checked ? "border-red bg-blush" : "border-red/40 bg-white"}`}>
      <label className={`flex items-start gap-3 ${disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}>
        <input
          id="f-charity"
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => c.set(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-red"
          aria-describedby="f-charity-hint"
        />
        <span className="font-semibold leading-snug">{CHARITY.text.checkbox[lang]}</span>
      </label>
      <p id="f-charity-hint" className="mt-2 pl-8 text-sm leading-relaxed text-muted">
        {disabled ? HINT.mixed[lang] : CHARITY.text.how[lang]}
        {!disabled && where === "cart" && boxIds.length > 1 ? ` ${HINT.whole[lang]}` : ""}
      </p>
    </div>
  );
}
