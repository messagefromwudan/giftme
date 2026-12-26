"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ADMIN_COOKIE, newSessionValue, passwordMatches, requireAdmin } from "@/lib/admin-auth";
import { OrderError, confirmAdventPair, getOrder, patchOrder, setGiftQuote, updateStatus, type GiftQuoteStatus } from "@/lib/orders";
import { createAdventPromoCodes } from "@/lib/codes";
import { setVideoLinkMessage } from "@/lib/messages";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/status";
import { giftQuote, send, sendStatusEmail } from "@/lib/emails";
import { clientIp, LIMITS, rateLimit } from "@/lib/ratelimit";

export async function login(_: unknown, form: FormData): Promise<{ error?: string }> {
  const wait = await rateLimit(LIMITS.adminLogin, clientIp(await headers()));
  if (wait) return { error: `Prea multe încercări. Încearcă din nou peste ${Math.ceil(wait / 60)} min.` };
  if (!passwordMatches(String(form.get("password") ?? ""))) return { error: "Parolă greșită." };
  // Return to the page the link pointed at (e.g. "Deschide în admin" in an email); admin paths only.
  const next = String(form.get("next") ?? "");
  const target = /^\/admin\/(comenzi\/GM-\d{1,9}\/|advent\/)?$/.test(next) ? next : "/admin/";
  const s = newSessionValue();
  (await cookies()).set(ADMIN_COOKIE, s.value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: s.maxAge,
  });
  redirect(target);
}

export async function logout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin/");
}

async function loadOrder(form: FormData) {
  await requireAdmin();
  const order = await getOrder(String(form.get("id") ?? ""));
  if (!order) throw new Error("NOT_FOUND");
  return order;
}

export async function changeStatus(form: FormData) {
  const order = await loadOrder(form);
  const status = String(form.get("status")) as OrderStatus;
  // "awaiting_approval" → "received" only happens when the BUYER approves (human-in-the-loop).
  if (!ORDER_STATUSES.includes(status) || status === "awaiting_approval") return;
  if (order.status === "awaiting_approval" && status !== "cancelled") return;
  const before = order.status;
  try {
    await updateStatus(order, status, "admin", String(form.get("note") ?? "").slice(0, 200) || undefined);
  } catch (e) {
    // Bringing back a cancelled limited-edition order when no numbers are left: keep it cancelled
    // and say why in the history.
    if (!(e instanceof OrderError && e.code === "SOLD_OUT")) throw e;
    await patchOrder(order, (o) =>
      o.history.push({ status: o.status, at: new Date().toISOString(), by: "admin", note: `Nu s-a reactivat: ${e.message}` }),
    );
    revalidatePath("/admin");
    return;
  }
  if (before !== status && form.get("notify") === "on") {
    const r = await sendStatusEmail(order);
    await patchOrder(order, (o) => (o.emails.status = r));
  }
  revalidatePath("/admin");
}

export async function quoteGift(form: FormData) {
  const order = await loadOrder(form);
  const amount = Number(form.get("amount"));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return;
  await setGiftQuote(order, amount, "admin");
  if (form.get("notify") === "on") {
    const q = giftQuote(order);
    const r = await send(order.buyer.email, q.subject, q.html);
    await patchOrder(order, (o) => (o.emails.status = r));
  }
  revalidatePath("/admin");
}

export async function giftStep(form: FormData) {
  const order = await loadOrder(form);
  const step = String(form.get("step")) as GiftQuoteStatus | "coordinator";
  await patchOrder(order, (o) => {
    if (!o.customGift) return;
    if (step === "coordinator") o.customGift.coordinatorApproved = true;
    // Never "buy" before payment, and never above the cap without coordinator approval.
    if (step === "paid" && o.customGift.status === "quoted") o.customGift.status = "paid";
    if (
      step === "bought" &&
      o.customGift.status === "paid" &&
      (!o.customGift.needsCoordinatorApproval || o.customGift.coordinatorApproved)
    )
      o.customGift.status = "bought";
    o.history.push({ status: o.status, at: new Date().toISOString(), by: "admin", note: `GM-09: ${step}` });
  });
  revalidatePath("/admin");
}

// ---------- QR message: video link ----------

export type VideoLinkResult = { ok?: string; error?: string };

/**
 * A video too big for the 50 MB upload (e.g. 6 GB) lives at YouTube (Unlisted) or Vimeo; the order's
 * QR message embeds it. Admin only: customers cannot add links from the form.
 */
export async function saveVideoLink(_: unknown, form: FormData): Promise<VideoLinkResult> {
  await requireAdmin();
  const order = await getOrder(String(form.get("id") ?? ""));
  if (!order) return { error: "Comanda nu există." };
  try {
    await setVideoLinkMessage(order, String(form.get("link") ?? ""));
  } catch (e) {
    if (e instanceof OrderError) return { error: e.message };
    throw e;
  }
  revalidatePath("/admin");
  return { ok: "Salvat. Același cod QR deschide acum videoul." };
}

// ---------- December Advent ----------

export type PromoResult = { created?: string[]; error?: string };

/** Makes promo codes for an Advent promo_code day (9.12, 15.12): random ones, or one exact code. */
export async function makePromoCodes(_: unknown, form: FormData): Promise<PromoResult> {
  await requireAdmin();
  const day = String(form.get("day") ?? "");
  const count = Math.round(Number(form.get("count") ?? 1));
  const limitRaw = String(form.get("maxUses") ?? "").trim();
  const maxUses = limitRaw === "" ? null : Math.round(Number(limitRaw));
  if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 10000)) return { error: "Limita trebuie să fie un număr între 1 și 10000, sau goală (fără limită)." };
  if (!Number.isFinite(count) || count < 1 || count > 200) return { error: "Poți face între 1 și 200 de coduri odată." };
  const custom = String(form.get("custom") ?? "").trim();
  const note = String(form.get("note") ?? "").trim().slice(0, 200);
  try {
    const r = await createAdventPromoCodes({ day, count, maxUses, custom: custom || undefined, note: note || undefined });
    revalidatePath("/admin/advent");
    if (r.taken) return { error: `Codul ${r.taken} există deja. Alege alt text.` };
    return { created: r.created };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** referral_pair (8.12): the team checked that two orders name each other; both get the discount. */
export async function confirmPair(form: FormData) {
  await requireAdmin();
  const a = await getOrder(String(form.get("a") ?? ""));
  const b = await getOrder(String(form.get("b") ?? ""));
  if (!a || !b) throw new Error("NOT_FOUND");
  await confirmAdventPair(a, b, "admin");
  revalidatePath("/admin");
}
