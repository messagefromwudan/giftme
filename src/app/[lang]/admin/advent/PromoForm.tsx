"use client";

import { useActionState, useState } from "react";
import { makePromoCodes, type PromoResult } from "../actions";

const INPUT = "w-full rounded-xl border border-black/25 px-3 py-2";

/** Make promo codes for an Advent promo_code day: N random codes, or one code with your own text. */
export function PromoForm({ days }: { days: { date: string; label: string; maxUses: number | null }[] }) {
  const [state, action, pending] = useActionState<PromoResult, FormData>(makePromoCodes, {});
  const [day, setDay] = useState(days[0]?.date ?? "");
  const defaults = days.find((d) => d.date === day);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Ziua
          <select name="day" value={day} onChange={(e) => setDay(e.target.value)} className={INPUT}>
            {days.map((d) => (
              <option key={d.date} value={d.date}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Câte coduri (aleatorii)
          <input name="count" type="number" min={1} max={200} defaultValue={1} className={INPUT} />
        </label>
        <label className="text-sm">
          Folosiri per cod (gol = fără limită)
          <input key={day} name="maxUses" type="number" min={1} max={10000} defaultValue={defaults?.maxUses ?? ""} className={INPUT} />
        </label>
        <label className="text-sm">
          Sau un singur cod cu textul tău (opțional)
          <input name="custom" maxLength={32} placeholder="ex. ROMANCE20" className={`${INPUT} uppercase`} />
        </label>
      </div>
      <label className="block text-sm">
        Notă (cui îl trimiteți, unde îl postați)
        <input name="note" maxLength={200} className={INPUT} />
      </label>
      <button className="btn btn-primary !min-h-10 !py-2" disabled={pending}>
        {pending ? "Se generează…" : "Generează"}
      </button>
      {state.error && (
        <p role="alert" className="font-medium text-red-dark">
          {state.error}
        </p>
      )}
      {state.created && state.created.length > 0 && (
        <div role="status" className="rounded-xl bg-green-50 p-3 text-sm">
          <p className="font-semibold">Coduri create ({state.created.length}):</p>
          <p className="mt-1 select-all break-words font-mono">{state.created.join("\n")}</p>
        </div>
      )}
    </form>
  );
}
