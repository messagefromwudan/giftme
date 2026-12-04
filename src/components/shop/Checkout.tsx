"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CHARITY, CUSTOM_BOX_ID, RULES, getBox, ruleDate, type Locale } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { getDict, href } from "@/i18n";
import { QuoteSummary } from "./QuoteSummary";
import { perkText } from "@/lib/advent-text";
import { PracticeNotice } from "./PracticeNotice";
import { useQuote } from "./useQuote";
import { CharityOption } from "../charity/CharityOption";
import { useCharity } from "../charity/useCharity";
import { useEditionFreeNumbers } from "../limited/useEditionStock";

type Form = {
  recipient: string;
  occasion: string;
  engraving: string;
  labels: string;
  perBoxNames: string;
  giftIdea: string;
  zone: "chisinau" | "moldova";
  city: string;
  address: string;
  date: string;
  name: string;
  email: string;
  phone: string;
  payment: "cash" | "transfer";
  code: string;
  notes: string;
  charityCard: string;
  // Advent extras (shown only when the day's offer asks for them).
  childName: string;
  editionNumber: string;
  engravingNames: string;
  pairWith: string;
  secondOn: boolean;
  secondBox: string;
  secondName: string;
  secondAddress: string;
  acceptTerms: boolean;
  acceptCustomTerms: boolean;
  website: string;
};

const EMPTY: Form = {
  recipient: "",
  occasion: "",
  engraving: "",
  labels: "",
  perBoxNames: "",
  giftIdea: "",
  zone: "chisinau",
  city: "",
  address: "",
  date: "",
  name: "",
  email: "",
  phone: "",
  payment: "cash",
  code: "",
  notes: "",
  charityCard: "",
  childName: "",
  editionNumber: "",
  engravingNames: "",
  pairWith: "",
  secondOn: false,
  secondBox: "",
  secondName: "",
  secondAddress: "",
  acceptTerms: false,
  acceptCustomTerms: false,
  website: "",
};

const DRAFT_KEY = "giftme-checkout-draft-v1";

export function Checkout({ lang }: { lang: Locale }) {
  const t = getDict(lang).shop;
  const router = useRouter();
  const cart = useCart();
  const [f, setF] = useState<Form>(EMPTY);
  const [appliedCode, setAppliedCode] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [step, setStep] = useState<"form" | "review">("form");
  const [submitError, setSubmitError] = useState("");
  const [sending, setSending] = useState(false);
  const startedAt = useRef(0);
  const idemKey = useRef("");

  const hasCustom = cart.items.some((i) => i.boxId === CUSTOM_BOX_ID);
  const boxCount = cart.count;
  // Box Caritabil: the box is donated through CEEF, so no recipient, personalization or address.
  const charity = useCharity(cart.items.map((i) => i.boxId)).active;
  const { data, loading, error: quoteError } = useQuote(cart.items, {
    zone: f.zone,
    code: appliedCode,
    email: f.email,
    phone: f.phone,
    date: f.date,
    charity,
  });

  // Advent: what today's offer gives this cart, as the server priced it.
  const perks = data?.quote.adventPerks ?? [];
  const giftFields = new Set(perks.flatMap((p) => (p.kind === "gift" ? p.fields : [])));
  const pairPerk = perks.find((p) => p.kind === "pair");
  const secondPerk = perks.find((p) => p.kind === "free_delivery" && p.secondAddress);
  const second = Boolean(secondPerk && f.secondOn && !charity);
  const secondBoxes = (data?.quote.lines ?? []).filter((l) => !getBox(l.boxId)?.custom);
  const fixedDate = data?.deliveryDates.fixed ? data.deliveryDates.min : null;
  const date = fixedDate ?? f.date;
  const editionLine = giftFields.has("editionNumber") ? data?.quote.lines.find((l) => getBox(l.boxId)?.limited) : undefined;
  const freeNumbers = useEditionFreeNumbers(editionLine?.boxId ?? null);
  const hasAdventFields = !charity && (giftFields.size > 0 || Boolean(pairPerk) || Boolean(secondPerk));

  // Restore a draft (without consents or the honeypot) so a reload doesn't lose typing.
  useEffect(() => {
    startedAt.current = Date.now();
    idemKey.current = crypto.randomUUID();
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from sessionStorage
      if (d) setF({ ...EMPTY, ...d, acceptTerms: false, acceptCustomTerms: false, website: "" });
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...f, website: "", acceptTerms: false, acceptCustomTerms: false }));
    } catch {}
  }, [f]);

  const HINTED: (keyof Form)[] = [
    "occasion",
    "engraving",
    "labels",
    "perBoxNames",
    "giftIdea",
    "email",
    "charityCard",
    "editionNumber",
    "engravingNames",
    "pairWith",
    ...(hasCustom || fixedDate ? ["date" as const] : []),
  ];
  const inp = (id: keyof Form) => {
    const described = [HINTED.includes(id) && `f-${id}-hint`, errors[id] && `f-${id}-err`].filter(Boolean).join(" ");
    return {
      id: `f-${id}`,
      name: id,
      className: INPUT_CLS,
      "aria-invalid": errors[id] ? true : undefined,
      "aria-describedby": described || undefined,
    };
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  if (cart.items.length === 0) {
    return (
      <div className="rounded-3xl bg-cream p-8 text-center">
        <p className="text-lg">{t.empty}</p>
        <Link href={`${href(lang)}#cutii`} className="btn btn-primary mt-6">
          {t.browse}
        </Link>
      </div>
    );
  }

  function validate(): boolean {
    const e: Partial<Record<keyof Form, string>> = {};
    const req = (k: keyof Form, ok: boolean) => {
      if (!ok) e[k] = t.required;
    };
    if (!charity) {
      req("recipient", f.recipient.trim().length >= 1);
      req("address", f.address.trim().length >= 5);
      req("date", Boolean(date));
      const dates = data?.deliveryDates;
      if (date && dates && (date < dates.min || date > dates.max)) e.date = t.dateRange(dates.min, dates.max);
      if (second) {
        req("secondName", f.secondName.trim().length >= 1);
        req("secondAddress", f.secondAddress.trim().length >= 5);
      }
      if (f.zone === "moldova") req("city", f.city.trim().length >= 2);
    }
    req("name", f.name.trim().length >= 2);
    req("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()));
    req("phone", /^\+?[\d\s()-]{6,20}$/.test(f.phone.trim()));
    req("acceptTerms", f.acceptTerms);
    if (hasCustom) {
      req("giftIdea", f.giftIdea.trim().length >= 3);
      req("acceptCustomTerms", f.acceptCustomTerms);
      if (f.zone !== "chisinau") e.zone = t.customChisinauOnly;
    }
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) document.getElementById(`f-${first}`)?.focus();
    return !first;
  }

  async function submit() {
    setSending(true);
    setSubmitError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idemKey.current },
        body: JSON.stringify({
          lang,
          items: cart.items,
          buyer: { name: f.name, email: f.email, phone: f.phone },
          ...(charity
            ? { charity: true, charityCard: f.charityCard, payment: "transfer" }
            : {
                recipient: { name: f.recipient },
                personalization: { occasion: f.occasion, engraving: f.engraving, labels: f.labels, perBoxNames: f.perBoxNames },
                delivery: { zone: f.zone, city: f.city, address: f.address, date },
                payment: f.payment,
                advent: {
                  childName: giftFields.has("childName") ? f.childName : "",
                  editionNumber: giftFields.has("editionNumber") && f.editionNumber ? Number(f.editionNumber) : undefined,
                  engravingNames: giftFields.has("engravingNames") ? f.engravingNames : "",
                  pairWith: pairPerk ? f.pairWith : "",
                  secondAddress: second
                    ? { name: f.secondName, address: f.secondAddress, boxId: f.secondBox || secondBoxes[0]?.boxId }
                    : undefined,
                },
              }),
          customGift: hasCustom ? { idea: f.giftIdea } : undefined,
          code: appliedCode || undefined,
          notes: f.notes,
          acceptTerms: f.acceptTerms,
          acceptCustomTerms: hasCustom ? f.acceptCustomTerms : undefined,
          website: f.website,
          startedAt: startedAt.current,
        }),
      });
      const json = await res.json();
      if (res.ok && json.order) {
        cart.clear();
        sessionStorage.removeItem(DRAFT_KEY);
        router.push(`${href(lang, "/comanda/trimisa/")}?id=${json.order.id}&t=${json.token}`);
        return;
      }
      setSubmitError(
        json.error === "TOO_FAST"
          ? t.errTooFast
          : json.error === "RATE_LIMITED"
            ? t.errRate
            : json.error === "CHECKOUT_CLOSED"
              ? t.closed
              : json.error === "STORE_UNAVAILABLE"
                ? t.errStore
                : json.error === "SOLD_OUT"
                  ? t.errSoldOut
                  : json.error === "EDITION_CLOSED"
                    ? t.errEditionClosed
                : json.error === "NOT_ON_SALE"
                  ? t.errNotOnSale
                : json.error === "SECOND_ADDRESS_NOT_AVAILABLE"
                  ? t.errSecondAddress
                : json.error === "INVALID_INPUT" || json.error === "INVALID_DATE"
                  ? t.fixErrors
                  : t.errGeneric,
      );
      if (json.error === "INVALID_INPUT" || json.error === "INVALID_DATE") setStep("form");
    } catch {
      setSubmitError(t.errGeneric);
    } finally {
      setSending(false);
    }
  }

  const codeInfo = data?.code;
  const open = data?.checkoutOpen ?? true;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <PracticeNotice lang={lang} />
        {!open && <p className="rounded-2xl bg-ink p-4 text-white">{t.closed}</p>}

        {step === "form" ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (validate()) {
                setStep("review");
                window.scrollTo({ top: 0 });
              }
            }}
            className="space-y-6"
          >
            <CharityOption lang={lang} boxIds={cart.items.map((i) => i.boxId)} where="cart" />

            {charity ? (
              <Section title={t.charityTitle}>
                <Field id="charityCard" label={t.charityCard} hint={t.charityCardHint}>
                  <textarea
                    {...inp("charityCard")}
                    rows={2}
                    value={f.charityCard}
                    onChange={(e) => set("charityCard", e.target.value)}
                    maxLength={200}
                    placeholder={CHARITY.defaultCard}
                  />
                </Field>
              </Section>
            ) : (
              <>
                <Section title={t.s1}>
                  <Field id="recipient" label={t.recipient} error={errors.recipient} required>
                    <input {...inp("recipient")} value={f.recipient} onChange={(e) => set("recipient", e.target.value)} maxLength={80} autoComplete="off" />
                  </Field>
                  <Field id="occasion" label={t.occasion} hint={t.occasionHint}>
                    <input {...inp("occasion")} value={f.occasion} onChange={(e) => set("occasion", e.target.value)} maxLength={80} />
                  </Field>
                </Section>

                <Section title={t.s2}>
                  <Field id="engraving" label={t.engraving} hint={t.engravingHint}>
                    <input {...inp("engraving")} value={f.engraving} onChange={(e) => set("engraving", e.target.value)} maxLength={60} />
                  </Field>
                  <Field id="labels" label={t.labels} hint={t.labelsHint}>
                    <textarea {...inp("labels")} rows={3} value={f.labels} onChange={(e) => set("labels", e.target.value)} maxLength={600} />
                  </Field>
                  {boxCount > 1 && (
                    <Field id="perBoxNames" label={t.perBoxNames} hint={t.perBoxNamesHint}>
                      <textarea {...inp("perBoxNames")} rows={3} value={f.perBoxNames} onChange={(e) => set("perBoxNames", e.target.value)} maxLength={2000} />
                    </Field>
                  )}
                </Section>

                {hasCustom && (
                  <Section title={t.giftTitle}>
                    <Field id="giftIdea" label={t.giftIdea} hint={t.giftHint} error={errors.giftIdea} required>
                      <textarea {...inp("giftIdea")} rows={2} value={f.giftIdea} onChange={(e) => set("giftIdea", e.target.value)} maxLength={300} />
                    </Field>
                  </Section>
                )}

                <Section title={t.s3}>
                  <fieldset>
                    <legend className="mb-2 font-medium">{t.zone}</legend>
                    <div className="flex flex-wrap gap-3" id="f-zone" tabIndex={-1}>
                      {(["chisinau", "moldova"] as const).map((z) => (
                        <label key={z} className={radioCls(f.zone === z)}>
                          <input type="radio" name="zone" value={z} checked={f.zone === z} onChange={() => set("zone", z)} className="accent-red" />
                          {z === "chisinau" ? t.zoneChisinau : t.zoneMoldova}
                        </label>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-muted">{t.zoneHint}</p>
                    {hasCustom && <p className="mt-1 text-sm text-muted">{t.customChisinauOnly}</p>}
                    {errors.zone && <p className="mt-1 text-sm font-medium text-red-dark">{errors.zone}</p>}
                  </fieldset>
                  {f.zone === "moldova" && (
                    <Field id="city" label={t.city} error={errors.city} required>
                      <input {...inp("city")} value={f.city} onChange={(e) => set("city", e.target.value)} maxLength={60} autoComplete="address-level2" />
                    </Field>
                  )}
                  <Field id="address" label={t.address} error={errors.address} required>
                    <input {...inp("address")} value={f.address} onChange={(e) => set("address", e.target.value)} maxLength={200} autoComplete="street-address" />
                  </Field>
                  <Field
                    id="date"
                    label={t.date}
                    hint={fixedDate ? t.fixedDateHint(ruleDate(fixedDate, lang)) : hasCustom ? t.customLeadHint(RULES.custom.minLeadDays) : undefined}
                    error={errors.date}
                    required
                  >
                    <input
                      {...inp("date")}
                      type="date"
                      value={date}
                      readOnly={Boolean(fixedDate)}
                      min={data?.deliveryDates.min}
                      max={data?.deliveryDates.max}
                      onChange={(e) => set("date", e.target.value)}
                    />
                  </Field>
                </Section>

                {hasAdventFields && (
                  <Section title={`🎄 ${t.adventTitle}`}>
                    {perks
                      .filter((p) => p.kind === "gift" || p.kind === "pair")
                      .map((p, i) => (
                        <p key={i} className="text-sm">
                          <strong>{p.name}</strong> · {perkText(p, lang)}
                        </p>
                      ))}
                    {giftFields.has("childName") && (
                      <Field id="childName" label={t.childName}>
                        <input {...inp("childName")} value={f.childName} onChange={(e) => set("childName", e.target.value)} maxLength={60} autoComplete="off" />
                      </Field>
                    )}
                    {giftFields.has("editionNumber") && editionLine && (
                      <Field id="editionNumber" label={t.editionNumber} hint={t.editionNumberHint}>
                        <select {...inp("editionNumber")} value={f.editionNumber} onChange={(e) => set("editionNumber", e.target.value)}>
                          <option value="">{t.editionNumberAny}</option>
                          {(freeNumbers ?? []).map((n) => (
                            <option key={n} value={String(n)}>
                              {String(n).padStart(2, "0")}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}
                    {giftFields.has("engravingNames") && (
                      <Field id="engravingNames" label={t.engravingNames} hint={t.engravingNamesHint}>
                        <input {...inp("engravingNames")} value={f.engravingNames} onChange={(e) => set("engravingNames", e.target.value)} maxLength={80} />
                      </Field>
                    )}
                    {pairPerk && (
                      <Field id="pairWith" label={t.pairWith} hint={t.pairWithHint}>
                        <input {...inp("pairWith")} value={f.pairWith} onChange={(e) => set("pairWith", e.target.value)} maxLength={120} autoComplete="off" />
                      </Field>
                    )}
                    {secondPerk && (
                      <>
                        <Check id="secondOn" checked={f.secondOn} onChange={(v) => set("secondOn", v)}>
                          {t.secondOn}
                        </Check>
                        {f.secondOn && (
                          <>
                            <Field id="secondBox" label={t.secondBox}>
                              <select {...inp("secondBox")} value={f.secondBox || secondBoxes[0]?.boxId || ""} onChange={(e) => set("secondBox", e.target.value)}>
                                {secondBoxes.map((l) => (
                                  <option key={l.boxId} value={l.boxId}>
                                    {l.name}
                                  </option>
                                ))}
                              </select>
                            </Field>
                            <Field id="secondName" label={t.secondName} error={errors.secondName} required>
                              <input {...inp("secondName")} value={f.secondName} onChange={(e) => set("secondName", e.target.value)} maxLength={80} autoComplete="off" />
                            </Field>
                            <Field id="secondAddress" label={t.secondAddress} error={errors.secondAddress} required>
                              <input {...inp("secondAddress")} value={f.secondAddress} onChange={(e) => set("secondAddress", e.target.value)} maxLength={200} />
                            </Field>
                          </>
                        )}
                      </>
                    )}
                  </Section>
                )}
              </>
            )}

            <Section title={t.s4}>
              <Field id="name" label={t.name} error={errors.name} required>
                <input {...inp("name")} value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} autoComplete="name" />
              </Field>
              <Field id="email" label={t.email} hint={t.emailHint} error={errors.email} required>
                <input {...inp("email")} type="email" inputMode="email" value={f.email} onChange={(e) => set("email", e.target.value)} maxLength={120} autoComplete="email" />
              </Field>
              <Field id="phone" label={t.phone} error={errors.phone} required>
                <input {...inp("phone")} type="tel" inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={20} autoComplete="tel" />
              </Field>
            </Section>

            <Section title={t.s5}>
              {charity ? (
                <p>{t.charityPayment}</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-3">
                    {(["cash", "transfer"] as const).map((p) => (
                      <label key={p} className={radioCls(f.payment === p)}>
                        <input type="radio" name="payment" value={p} checked={f.payment === p} onChange={() => set("payment", p)} className="accent-red" />
                        {p === "cash" ? t.cash : t.transfer}
                      </label>
                    ))}
                  </div>
                  {f.payment === "transfer" && <p className="text-sm text-muted">{t.transferHint}</p>}
                </>
              )}

              <Field id="code" label={t.code}>
                <div className="flex gap-2">
                  <input {...inp("code")} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} maxLength={40} autoComplete="off" />
                  <button type="button" className="btn btn-ghost shrink-0" onClick={() => setAppliedCode(f.code.trim())}>
                    {t.codeApply}
                  </button>
                </div>
                {appliedCode && codeInfo && (
                  <p className="mt-1 text-sm" role="status">
                    {codeInfo.rejected
                      ? t.codeRejected[codeInfo.rejected] ?? t.codeRejected.not_found
                      : codeInfo.applied
                        ? `✓ ${codeInfo.code}`
                        : t.codeNotBest}
                  </p>
                )}
              </Field>

              <Field id="notes" label={t.notes}>
                <textarea {...inp("notes")} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} />
              </Field>

              {/* Honeypot: hidden from people and screen readers; bots tend to fill it. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" name="website" value={f.website} onChange={(e) => set("website", e.target.value)} />
                </label>
              </div>

              <Check id="acceptTerms" checked={f.acceptTerms} onChange={(v) => set("acceptTerms", v)} error={errors.acceptTerms}>
                {t.terms}{" "}
                <a href={href(lang, "/termeni/")} target="_blank" className="underline">
                  {t.termsLink}
                </a>{" "}
                {t.and}{" "}
                <a href={href(lang, "/confidentialitate/")} target="_blank" className="underline">
                  {t.privacyLink}
                </a>
                .
              </Check>
              {hasCustom && (
                <Check id="acceptCustomTerms" checked={f.acceptCustomTerms} onChange={(v) => set("acceptCustomTerms", v)} error={errors.acceptCustomTerms}>
                  {t.customTerms}{" "}
                  <a href={`${href(lang, "/termeni/")}#gm-09`} target="_blank" className="underline">
                    {t.customTermsLink}
                  </a>
                  .
                </Check>
              )}
            </Section>

            {Object.values(errors).some(Boolean) && (
              <p role="alert" className="font-medium text-red-dark">
                {t.fixErrors}
              </p>
            )}
            <button type="submit" className="btn btn-primary w-full sm:w-auto">
              {t.review} →
            </button>
          </form>
        ) : (
          <Review
            lang={lang}
            f={{ ...f, date }}
            hasCustom={hasCustom}
            charity={charity}
            advent={[
              ...(giftFields.has("childName") ? [[t.childName, f.childName] as [string, string]] : []),
              ...(giftFields.has("editionNumber") ? [[t.editionNumber, f.editionNumber || t.editionNumberAny] as [string, string]] : []),
              ...(giftFields.has("engravingNames") ? [[t.engravingNames, f.engravingNames] as [string, string]] : []),
              ...(pairPerk ? [[t.pairWith, f.pairWith] as [string, string]] : []),
              ...(second
                ? [[t.secondAddress, `${getBox(f.secondBox || secondBoxes[0]?.boxId || "")?.name ?? ""} → ${f.secondName} · ${f.secondAddress}`] as [string, string]]
                : []),
            ]}
            onEdit={() => setStep("form")}
          >
            {submitError && (
              <p role="alert" className="font-medium text-red-dark">
                {submitError}
              </p>
            )}
            <button type="button" className="btn btn-primary w-full" disabled={sending || !open} onClick={submit}>
              {sending ? t.sending : t.confirm}
            </button>
          </Review>
        )}
      </div>

      <aside className="h-fit rounded-3xl bg-cream p-6 lg:sticky lg:top-24">
        <QuoteSummary lang={lang} quote={data?.quote ?? null} loading={loading} showFreeHint={!charity && f.zone === "chisinau"} thumbs />
        {(quoteError === "SOLD_OUT" || quoteError === "EDITION_CLOSED" || quoteError === "NOT_ON_SALE") && (
          <p className="text-sm font-medium text-red-dark">
            {quoteError === "SOLD_OUT" ? t.errSoldOut : quoteError === "NOT_ON_SALE" ? t.errNotOnSale : t.errEditionClosed}
          </p>
        )}
      </aside>
    </div>
  );
}

const INPUT_CLS =
  "w-full rounded-xl border border-black/25 bg-white px-4 py-3 text-base outline-none focus:border-ink aria-[invalid=true]:border-2 aria-[invalid=true]:border-red";

const radioCls = (on: boolean) =>
  `flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-4 ${on ? "border-ink bg-white font-semibold" : "border-black/25"}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-3xl p-5 ring-1 ring-black/10 sm:p-6">
      <legend className="px-2 font-display text-2xl font-black">{title}</legend>
      {children}
    </fieldset>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  required,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={`f-${id}`} className="mb-1 block font-medium">
        {label}
        {required && <span aria-hidden="true" className="text-red-dark"> *</span>}
      </label>
      {children}
      {hint && (
        <p id={`f-${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`f-${id}-err`} className="mt-1 text-sm font-medium text-red-dark">
          {error}
        </p>
      )}
    </div>
  );
}

function Check({
  id,
  checked,
  onChange,
  error,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="flex items-start gap-3">
        <input
          id={`f-${id}`}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 size-5 accent-red"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `f-${id}-err` : undefined}
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={`f-${id}-err`} className="mt-1 text-sm font-medium text-red-dark">
          {error}
        </p>
      )}
    </div>
  );
}

function Review({
  lang,
  f,
  hasCustom,
  charity,
  advent,
  onEdit,
  children,
}: {
  lang: Locale;
  f: Form;
  hasCustom: boolean;
  charity: boolean;
  /** Advent extras the customer filled in, as [label, value]. */
  advent: [string, string][];
  onEdit: () => void;
  children: ReactNode;
}) {
  const t = getDict(lang).shop;
  const rows: [string, string][] = charity
    ? [
        [t.charityTitle, t.charityRecipient],
        [t.charityCard, f.charityCard.trim() || CHARITY.defaultCard],
        [t.s4, `${f.name} · ${f.email} · ${f.phone}`],
        [t.s5, `${t.transfer}. ${t.transferHint}`],
        [t.notes, f.notes],
      ]
    : [
        [t.recipient, f.recipient],
        [t.occasion, f.occasion],
        [t.engraving, f.engraving],
        [t.labels, f.labels],
        [t.perBoxNames, f.perBoxNames],
        ...(hasCustom ? [[t.giftIdea, f.giftIdea] as [string, string]] : []),
        [t.s3, `${f.zone === "chisinau" ? t.zoneChisinau : f.city} · ${f.address} · ${f.date}`],
        ...advent,
        [t.s4, `${f.name} · ${f.email} · ${f.phone}`],
        [t.s5, f.payment === "cash" ? t.cash : `${t.transfer}. ${t.transferHint}`],
        [t.notes, f.notes],
      ];
  return (
    <section aria-labelledby="review-title" className="space-y-5 rounded-3xl p-6 ring-1 ring-black/10">
      <div className="flex items-center justify-between gap-4">
        <h2 id="review-title" className="text-2xl">
          {t.reviewTitle}
        </h2>
        <button type="button" onClick={onEdit} className="text-sm font-semibold underline">
          {t.edit}
        </button>
      </div>
      <dl className="divide-y divide-black/10">
        {rows
          .filter(([, v]) => v.trim())
          .map(([k, v]) => (
            <div key={k} className="grid gap-1 py-2 sm:grid-cols-[200px_1fr]">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="whitespace-pre-line break-words">{v}</dd>
            </div>
          ))}
      </dl>
      {children}
    </section>
  );
}
