import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ADVENT, adventOfferName } from "@/lib/catalog";
import { adventAdminData, adventPairs, listOrders } from "@/lib/orders";
import { confirmPair } from "../actions";
import { AdminGate, AdminProblem, STORAGE_PROBLEM, StatusBadge, chisinauTime, loadOrProblem } from "../ui";
import { PromoForm } from "./PromoForm";

export const metadata: Metadata = { title: "Admin · Advent", robots: { index: false, follow: false } };

export default function AdminAdventPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Suspense fallback={<p>Se încarcă…</p>}>
        <AdminGate>
          <Advent />
        </AdminGate>
      </Suspense>
    </main>
  );
}

async function Advent() {
  const loaded = await loadOrProblem(async () => ({ ...(await adventAdminData()), orders: await listOrders(1000) }));
  if (!loaded.ok) return <AdminProblem title="Baza de date nu răspunde">{STORAGE_PROBLEM}</AdminProblem>;
  const { codes, limits, orders } = loaded.data;
  const promoDays = ADVENT.days.flatMap((d) =>
    d.discount?.type === "promo_code"
      ? [{ date: d.date, label: `${adventOfferName(d.date)} · −${d.discount.percent}% · ${d.title.ro}`, maxUses: d.discount.maxUses }]
      : [],
  );
  const pairs = adventPairs(orders);
  const adventOrders = orders.filter((o) => o.quote.offer?.name.startsWith("ADVENT") || o.quote.adventPerks?.length);

  return (
    <div className="space-y-8">
      <Link href="/admin/" className="text-sm underline">
        ← Toate comenzile
      </Link>
      <h1 className="text-4xl">🎄 Calendarul de Advent</h1>

      <Card title="Coduri promoționale">
        <p className="mb-4 text-sm text-muted">
          Un cod merge doar în ziua lui (ora Chișinăului), la boxurile zilei, și nu se cumulează cu alte oferte. Limita de
          folosiri se numără sigur, și la comenzi simultane.
        </p>
        <PromoForm days={promoDays} />
      </Card>

      <Card title={`Coduri create (${codes.length})`}>
        {codes.length === 0 ? (
          <p className="text-sm">Niciun cod încă.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr>
                  {["Cod", "Tip", "Ziua", "Folosiri", "Valabil", "Notă / comanda"].map((h) => (
                    <th key={h} className="px-2 py-1 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {codes.map((c) => (
                  <tr key={c.code}>
                    <td className="px-2 py-1 font-mono">{c.code}</td>
                    <td className="px-2 py-1">{c.kind === "promo" ? "promo" : "voucher"}</td>
                    <td className="px-2 py-1">{c.day ?? ""}</td>
                    <td className="px-2 py-1">
                      {c.uses}
                      {c.maxUses !== null ? ` / ${c.maxUses}` : " (fără limită)"}
                    </td>
                    <td className="px-2 py-1">
                      {c.voucher
                        ? `−${c.voucher.percent}% · ${c.voucher.validFrom}…${c.voucher.validUntil}${c.voucher.deliveryFrom ? ` · livrări ${c.voucher.deliveryFrom}…${c.voucher.deliveryUntil}` : ""}`
                        : c.day}
                    </td>
                    <td className="px-2 py-1">{c.sourceOrderId ?? c.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {limits.length > 0 && (
        <Card title="Oferte limitate (primele N comenzi)">
          <ul className="text-sm">
            {limits.map((l) => (
              <li key={l.date}>
                {adventOfferName(l.date)}: {l.used} / {l.limit} locuri ocupate
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Perechi (comandă în pereche)">
        <p className="mb-3 text-sm text-muted">
          Două comenzi din aceeași zi care se menționează reciproc (email, telefon sau număr de comandă). „Confirmă” recalculează
          ambele comenzi cu reducerea perechii, doar dacă le avantajează (ofertele nu se cumulează).
        </p>
        {pairs.length === 0 ? (
          <p className="text-sm">Nicio comandă care să menționeze pe cineva.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {pairs.map(({ order: o, partner, mutual }) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 rounded-xl p-2 ring-1 ring-black/10">
                <Link href={`/admin/comenzi/${o.id}/`} className="font-semibold underline">
                  {o.id}
                </Link>
                <span>
                  {o.buyer.name} menționează „{o.advent?.pairWith}”
                </span>
                {partner ? (
                  <span>
                    → <Link href={`/admin/comenzi/${partner.id}/`} className="underline">{partner.id}</Link>{" "}
                    {mutual ? "✓ reciproc" : "(nu îl menționează înapoi)"}
                  </span>
                ) : (
                  <span className="text-muted">→ nicio comandă găsită</span>
                )}
                {o.advent?.pairOrderId ? (
                  <span className="rounded bg-green-100 px-2">confirmată cu {o.advent.pairOrderId}</span>
                ) : (
                  partner &&
                  mutual &&
                  o.id < partner.id && (
                    <form action={confirmPair}>
                      <input type="hidden" name="a" value={o.id} />
                      <input type="hidden" name="b" value={partner.id} />
                      <button className="btn btn-primary !min-h-8 !py-1 text-sm">Confirmă perechea</button>
                    </form>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={`Comenzi cu oferte Advent (${adventOrders.length})`}>
        <ul className="space-y-1 text-sm">
          {adventOrders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/comenzi/${o.id}/`} className="font-semibold underline">
                {o.id}
              </Link>
              <span>{chisinauTime(o.createdAt)}</span>
              <StatusBadge status={o.status} />
              <span>{o.quote.offer?.name.startsWith("ADVENT") ? `${o.quote.offer.name} −${o.quote.offer.discount} MDL` : ""}</span>
              <span className="text-muted">{(o.quote.adventPerks ?? []).map((p) => `${p.name} ${p.kind}`).join(", ")}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl p-5 ring-1 ring-black/10">
      <h2 className="mb-3 text-xl">{title}</h2>
      {children}
    </section>
  );
}
