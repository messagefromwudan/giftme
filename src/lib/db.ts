import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BOXES, phoneKey } from "./catalog";
import type { AdventCodeRecord, CodeRecord } from "./codes";
import type { Order } from "./orders";
import type { Message } from "./messages";

// The ONLY module that talks to storage. Production: Supabase Postgres + private Storage,
// accessed with the service-role key from the server only (see supabase/migrations).
// Locally and in unit tests: an in-memory implementation with the same behaviour.

export type InsertCodeResult = "ok" | "code_taken" | "owner_has_code";

export interface Db {
  nextOrderId(): Promise<string>;
  insertOrder(order: Order): Promise<void>;
  saveOrder(order: Order): Promise<void>;
  getOrder(id: string): Promise<Order | null>;
  /** Newest first. */
  listOrders(limit: number): Promise<Order[]>;
  orderIdsByEmail(email: string): Promise<string[]>;
  /** Orders whose buyer phone has the same last 8 digits (see phoneKey). */
  orderIdsByPhone(key: string): Promise<string[]>;

  /** Order id stored for this key within the last 24 h, if any. */
  idempotentOrderId(key: string): Promise<string | null>;
  /** Stores key → orderId unless the key exists; returns the order id that owns the key. */
  claimIdempotencyKey(key: string, orderId: string): Promise<string>;

  getCode(code: string): Promise<CodeRecord | null>;
  insertCode(rec: CodeRecord): Promise<InsertCodeResult>;
  referralCodeOf(email: string): Promise<string | null>;
  passCodeUsed(code: string): Promise<boolean>;
  /** Atomic single use; false if already used or expired. */
  claimPassCode(code: string, orderId: string): Promise<boolean>;
  addReferralUse(code: string, orderId: string): Promise<void>;
  addCredit(email: string): Promise<void>;
  /** Atomic; false when there was no credit to spend. */
  spendCredit(email: string): Promise<boolean>;
  credits(email: string): Promise<number>;

  /** Limited editions: gives `quantity` numbers of the edition to the order, the lowest free ones,
   *  atomically. Returns them in order, or null when fewer are left (then nothing is taken). The
   *  same order asking again gets the same numbers back. */
  claimEdition(boxId: string, orderId: string, quantity: number, preferred?: number): Promise<number[] | null>;
  /** The numbers of this edition already taken (for "pick your number"). */
  editionTakenNumbers(boxId: string): Promise<number[]>;
  /** Gives back the order's numbers of this edition (order cancelled); returns how many. */
  releaseEdition(boxId: string, orderId: string): Promise<number>;
  /** Live stock of a limited edition. */
  editionStock(boxId: string): Promise<{ total: number; remaining: number }>;

  /** Advent promo codes and vouchers (table advent_codes). */
  getAdventCode(code: string): Promise<AdventCodeRecord | null>;
  /** false when the code already exists. */
  insertAdventCode(rec: AdventCodeRecord): Promise<boolean>;
  /** Promo codes and vouchers, newest first, with how many orders used each. */
  listAdventCodes(limit: number): Promise<(AdventCodeRecord & { uses: number })[]>;
  /** Advent limits (first_orders places, code uses): records that the order uses `key`, atomically,
   *  unless `limit` uses are already taken. The same order asking again gets true. null = no limit. */
  claimAdventUse(key: string, orderId: string, limit: number | null): Promise<boolean>;
  adventUseCount(key: string): Promise<number>;

  /** Fixed-window counter; returns the hit count in the current window. */
  rateHit(key: string, windowSec: number): Promise<number>;

  insertMessage(m: Message): Promise<void>;
  saveMessage(m: Message): Promise<void>;
  getMessage(id: string): Promise<Message | null>;
  /** Newest first. */
  messagesForOrder(orderId: string): Promise<Message[]>;
  deleteMessage(id: string): Promise<void>;
  /** Messages whose retention ended (30 days after the PASS-IT-ON reveal). */
  expiredMessages(now: Date): Promise<Message[]>;
  /** Messages whose PASS-IT-ON code was never revealed (deleted from RULES.unrevealedMessagesDeleteOn). */
  unrevealedMessages(): Promise<Message[]>;

  /** Cheap query that counts as activity (keeps a free Supabase project from pausing). */
  ping(): Promise<void>;
  /** Deletes expired rate-limit windows and idempotency keys older than 24 h. */
  cleanup(): Promise<{ rateLimits: number; idempotencyKeys: number }>;

  /** Private bucket for audio/video messages. */
  media: {
    uploadUrl(path: string): Promise<{ signedUrl: string; token: string; path: string }>;
    signedUrl(path: string, expiresInSec: number): Promise<string>;
    remove(paths: string[]): Promise<void>;
  };
}

export class StoreUnavailableError extends Error {
  constructor() {
    super("Storage is not configured");
    this.name = "StoreUnavailableError";
  }
}

const DAY_MS = 86_400_000;
export const MEDIA_BUCKET = "messages";

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

type OrderRow = {
  id: string;
  token: string;
  created_at: string;
  updated_at: string;
  lang: string;
  source: string;
  status: string;
  buyer_email: string;
  total_mdl: number;
  simulated: boolean;
  data: Order;
};

const orderRow = (o: Order): OrderRow => ({
  id: o.id,
  token: o.token,
  created_at: o.createdAt,
  updated_at: o.updatedAt,
  lang: o.lang,
  source: o.source,
  status: o.status,
  buyer_email: o.buyer.email,
  total_mdl: o.quote.total,
  simulated: true,
  data: o,
});

const itemRows = (o: Order) =>
  o.quote.lines.map((l) => ({
    order_id: o.id,
    box_id: l.boxId,
    quantity: l.quantity,
    unit_price: l.unitPrice,
    line_total: l.lineTotal,
  }));

type CodeRow = {
  code: string;
  type: CodeRecord["type"];
  created_at: string;
  owner_email: string | null;
  expires_at: string | null;
  source_order_id: string | null;
  used_by_order_id: string | null;
};

const fromCodeRow = (r: CodeRow): CodeRecord => ({
  code: r.code,
  type: r.type,
  createdAt: r.created_at,
  ...(r.owner_email ? { ownerEmail: r.owner_email } : {}),
  ...(r.expires_at ? { expiresAt: r.expires_at } : {}),
  ...(r.source_order_id ? { sourceOrderId: r.source_order_id } : {}),
});

type MessageRow = {
  id: string;
  order_id: string;
  kind: Message["kind"];
  body: string | null;
  storage_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  video_provider?: "youtube" | "vimeo" | null;
  video_id?: string | null;
  video_hash?: string | null;
  created_at: string;
  revealed_at: string | null;
  pass_code: string | null;
  delete_after: string | null;
};

const messageRow = (m: Message): MessageRow => ({
  id: m.id,
  order_id: m.orderId,
  kind: m.kind,
  body: m.body ?? null,
  storage_path: m.storagePath ?? null,
  mime_type: m.mimeType ?? null,
  size_bytes: m.sizeBytes ?? null,
  // Only sent for video links: the other kinds keep working before the 20261226 migration is run.
  ...(m.kind === "video_link" ? { video_provider: m.videoProvider ?? null, video_id: m.videoId ?? null, video_hash: m.videoHash ?? null } : {}),
  created_at: m.createdAt,
  revealed_at: m.revealedAt ?? null,
  pass_code: m.passCode ?? null,
  delete_after: m.deleteAfter ?? null,
});

const fromMessageRow = (r: MessageRow): Message => ({
  id: r.id,
  orderId: r.order_id,
  kind: r.kind,
  ...(r.body != null ? { body: r.body } : {}),
  ...(r.storage_path ? { storagePath: r.storage_path } : {}),
  ...(r.mime_type ? { mimeType: r.mime_type } : {}),
  ...(r.size_bytes != null ? { sizeBytes: r.size_bytes } : {}),
  ...(r.video_provider ? { videoProvider: r.video_provider } : {}),
  ...(r.video_id ? { videoId: r.video_id } : {}),
  ...(r.video_hash ? { videoHash: r.video_hash } : {}),
  createdAt: r.created_at,
  ...(r.revealed_at ? { revealedAt: r.revealed_at } : {}),
  ...(r.pass_code ? { passCode: r.pass_code } : {}),
  ...(r.delete_after ? { deleteAfter: r.delete_after } : {}),
});

type AdventCodeRow = {
  code: string;
  kind: AdventCodeRecord["kind"];
  created_at: string;
  advent_date: string | null;
  max_uses: number | null;
  percent: number | null;
  box_ids: string[] | null;
  valid_from: string | null;
  valid_until: string | null;
  delivery_from: string | null;
  delivery_until: string | null;
  source_order_id: string | null;
  note: string | null;
};

const adventCodeRow = (r: AdventCodeRecord): AdventCodeRow => ({
  code: r.code,
  kind: r.kind,
  created_at: r.createdAt,
  advent_date: r.day ?? null,
  max_uses: r.maxUses ?? null,
  percent: r.voucher?.percent ?? null,
  box_ids: r.voucher ? [...r.voucher.boxIds] : null,
  valid_from: r.voucher?.validFrom ?? null,
  valid_until: r.voucher?.validUntil ?? null,
  delivery_from: r.voucher?.deliveryFrom ?? null,
  delivery_until: r.voucher?.deliveryUntil ?? null,
  source_order_id: r.sourceOrderId ?? null,
  note: r.note ?? null,
});

const fromAdventCodeRow = (r: AdventCodeRow): AdventCodeRecord => ({
  code: r.code,
  kind: r.kind,
  createdAt: r.created_at,
  ...(r.advent_date ? { day: String(r.advent_date).slice(0, 10) } : {}),
  maxUses: r.max_uses ?? null,
  ...(r.kind === "voucher" && r.percent != null && r.valid_from && r.valid_until
    ? {
        voucher: {
          percent: r.percent,
          boxIds: r.box_ids ?? [],
          validFrom: String(r.valid_from).slice(0, 10),
          validUntil: String(r.valid_until).slice(0, 10),
          ...(r.delivery_from ? { deliveryFrom: String(r.delivery_from).slice(0, 10) } : {}),
          ...(r.delivery_until ? { deliveryUntil: String(r.delivery_until).slice(0, 10) } : {}),
        },
      }
    : {}),
  ...(r.source_order_id ? { sourceOrderId: r.source_order_id } : {}),
  ...(r.note ? { note: r.note } : {}),
});

/** The advent_uses key of a promo code or voucher. */
export const adventCodeKey = (code: string) => `CODE:${code}`;

class DbError extends Error {
  constructor(op: string, err: { message: string; code?: string }) {
    super(`${op}: ${err.message}`);
    this.name = "DbError";
  }
}

function check<T>(op: string, res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new DbError(op, res.error);
  return res.data;
}

export class SupabaseDb implements Db {
  constructor(private sb: SupabaseClient) {}

  async nextOrderId() {
    return check("next_order_id", await this.sb.rpc("giftme_next_order_id")) as string;
  }

  async insertOrder(o: Order) {
    check("insert order", await this.sb.from("orders").insert(orderRow(o)));
    const items = await this.sb.from("order_items").insert(itemRows(o));
    if (items.error) {
      await this.sb.from("orders").delete().eq("id", o.id);
      throw new DbError("insert order_items", items.error);
    }
  }

  async saveOrder(o: Order) {
    const { id, ...row } = orderRow(o);
    check("save order", await this.sb.from("orders").update(row).eq("id", id));
    check("save order_items", await this.sb.from("order_items").upsert(itemRows(o)));
  }

  async getOrder(id: string) {
    const data = check("get order", await this.sb.from("orders").select("data").eq("id", id).maybeSingle());
    return (data?.data as Order | undefined) ?? null;
  }

  async listOrders(limit: number) {
    const data = check(
      "list orders",
      await this.sb.from("orders").select("data").order("created_at", { ascending: false }).limit(limit),
    );
    return (data ?? []).map((r) => r.data as Order);
  }

  async orderIdsByEmail(email: string) {
    const data = check("orders by email", await this.sb.from("orders").select("id").eq("buyer_email", email));
    return (data ?? []).map((r) => r.id as string);
  }

  async orderIdsByPhone(key: string) {
    if (!key) return [];
    const data = check("orders by phone", await this.sb.from("orders").select("id").eq("buyer_phone_key", key));
    return (data ?? []).map((r) => r.id as string);
  }

  async idempotentOrderId(key: string) {
    const data = check(
      "get idempotency key",
      await this.sb
        .from("idempotency_keys")
        .select("order_id")
        .eq("key", key)
        .gt("created_at", new Date(Date.now() - DAY_MS).toISOString())
        .maybeSingle(),
    );
    return (data?.order_id as string | undefined) ?? null;
  }

  async claimIdempotencyKey(key: string, orderId: string) {
    // Expired keys may be reused: clear this key if it is older than 24 h, then try to claim it.
    await this.sb.from("idempotency_keys").delete().eq("key", key).lt("created_at", new Date(Date.now() - DAY_MS).toISOString());
    const ins = await this.sb.from("idempotency_keys").insert({ key, order_id: orderId });
    if (!ins.error) return orderId;
    if (ins.error.code !== "23505") throw new DbError("claim idempotency key", ins.error);
    return (await this.idempotentOrderId(key)) ?? orderId;
  }

  async getCode(code: string) {
    const data = check("get code", await this.sb.from("discount_codes").select("*").eq("code", code).maybeSingle());
    return data ? fromCodeRow(data as CodeRow) : null;
  }

  async insertCode(rec: CodeRecord): Promise<InsertCodeResult> {
    const res = await this.sb.from("discount_codes").insert({
      code: rec.code,
      type: rec.type,
      created_at: rec.createdAt,
      owner_email: rec.ownerEmail ?? null,
      expires_at: rec.expiresAt ?? null,
      source_order_id: rec.sourceOrderId ?? null,
    });
    if (!res.error) return "ok";
    if (res.error.code !== "23505") throw new DbError("insert code", res.error);
    return /one_referral_per_owner/.test(`${res.error.message} ${(res.error as { details?: string }).details ?? ""}`)
      ? "owner_has_code"
      : "code_taken";
  }

  async referralCodeOf(email: string) {
    const data = check(
      "referral code of",
      await this.sb.from("discount_codes").select("code").eq("type", "REFERRAL").eq("owner_email", email).maybeSingle(),
    );
    return (data?.code as string | undefined) ?? null;
  }

  async passCodeUsed(code: string) {
    const data = check(
      "pass code used",
      await this.sb.from("discount_codes").select("used_by_order_id").eq("code", code).maybeSingle(),
    );
    return Boolean(data?.used_by_order_id);
  }

  async claimPassCode(code: string, orderId: string) {
    return check("claim pass code", await this.sb.rpc("giftme_claim_pass_code", { p_code: code, p_order_id: orderId })) as boolean;
  }

  async addReferralUse(code: string, orderId: string) {
    check("referral use", await this.sb.from("referral_uses").upsert({ code, order_id: orderId }));
  }

  async addCredit(email: string) {
    check("add credit", await this.sb.rpc("giftme_add_credit", { p_email: email }));
  }

  async spendCredit(email: string) {
    return check("spend credit", await this.sb.rpc("giftme_spend_credit", { p_email: email })) as boolean;
  }

  async credits(email: string) {
    const data = check("credits", await this.sb.from("referral_credits").select("credits").eq("email", email).maybeSingle());
    return (data?.credits as number | undefined) ?? 0;
  }

  async claimEdition(boxId: string, orderId: string, quantity: number, preferred?: number) {
    const data = check(
      "claim edition",
      preferred
        ? await this.sb.rpc("giftme_claim_edition_preferred", { p_box_id: boxId, p_order_id: orderId, p_quantity: quantity, p_preferred: preferred })
        : await this.sb.rpc("giftme_claim_edition", { p_box_id: boxId, p_order_id: orderId, p_quantity: quantity }),
    ) as number[] | null;
    return data && data.length ? data.map(Number) : null;
  }

  async editionTakenNumbers(boxId: string) {
    const data = check("edition numbers", await this.sb.from("edition_numbers").select("number").eq("box_id", boxId));
    return (data ?? []).map((r) => Number(r.number)).sort((a, b) => a - b);
  }

  async getAdventCode(code: string) {
    const data = check("get advent code", await this.sb.from("advent_codes").select("*").eq("code", code).maybeSingle());
    return data ? fromAdventCodeRow(data as AdventCodeRow) : null;
  }

  async insertAdventCode(rec: AdventCodeRecord) {
    const res = await this.sb.from("advent_codes").insert(adventCodeRow(rec));
    if (!res.error) return true;
    if (res.error.code === "23505") return false;
    throw new DbError("insert advent code", res.error);
  }

  async listAdventCodes(limit: number) {
    const rows = check(
      "list advent codes",
      await this.sb.from("advent_codes").select("*").order("created_at", { ascending: false }).limit(limit),
    ) as AdventCodeRow[] | null;
    const codes = (rows ?? []).map(fromAdventCodeRow);
    const keys = codes.map((c) => adventCodeKey(c.code));
    const uses = keys.length
      ? ((check("advent code uses", await this.sb.from("advent_uses").select("key").in("key", keys)) ?? []) as { key: string }[])
      : [];
    return codes.map((c) => ({ ...c, uses: uses.filter((u) => u.key === adventCodeKey(c.code)).length }));
  }

  async claimAdventUse(key: string, orderId: string, limit: number | null) {
    return check("claim advent use", await this.sb.rpc("giftme_claim_advent_use", { p_key: key, p_order_id: orderId, p_limit: limit })) as boolean;
  }

  async adventUseCount(key: string) {
    const res = await this.sb.from("advent_uses").select("key", { head: true, count: "exact" }).eq("key", key);
    check("advent use count", res);
    return res.count ?? 0;
  }

  async releaseEdition(boxId: string, orderId: string) {
    return check("release edition", await this.sb.rpc("giftme_release_edition", { p_box_id: boxId, p_order_id: orderId })) as number;
  }

  async editionStock(boxId: string) {
    const data = check("edition stock", await this.sb.rpc("giftme_edition_stock", { p_box_id: boxId })) as
      | { total: number; remaining: number }[]
      | null;
    const row = data?.[0];
    if (!row) throw new Error(`edition stock: no limited edition ${boxId}`);
    return { total: Number(row.total), remaining: Number(row.remaining) };
  }

  async rateHit(key: string, windowSec: number) {
    return check("rate hit", await this.sb.rpc("giftme_rate_hit", { p_key: key, p_window_seconds: windowSec })) as number;
  }

  async insertMessage(m: Message) {
    check("insert message", await this.sb.from("messages").insert(messageRow(m)));
  }

  async saveMessage(m: Message) {
    const { id, ...row } = messageRow(m);
    check("save message", await this.sb.from("messages").update(row).eq("id", id));
  }

  async getMessage(id: string) {
    const data = check("get message", await this.sb.from("messages").select("*").eq("id", id).maybeSingle());
    return data ? fromMessageRow(data as MessageRow) : null;
  }

  async messagesForOrder(orderId: string) {
    const data = check(
      "messages for order",
      await this.sb.from("messages").select("*").eq("order_id", orderId).order("created_at", { ascending: false }),
    );
    return (data ?? []).map((r) => fromMessageRow(r as MessageRow));
  }

  async deleteMessage(id: string) {
    check("delete message", await this.sb.from("messages").delete().eq("id", id));
  }

  async expiredMessages(now: Date) {
    const data = check(
      "expired messages",
      await this.sb.from("messages").select("*").lt("delete_after", now.toISOString()).limit(200),
    );
    return (data ?? []).map((r) => fromMessageRow(r as MessageRow));
  }

  async unrevealedMessages() {
    const data = check(
      "unrevealed messages",
      await this.sb.from("messages").select("*").is("revealed_at", null).limit(200),
    );
    return (data ?? []).map((r) => fromMessageRow(r as MessageRow));
  }

  async ping() {
    check("ping", await this.sb.from("orders").select("id", { head: true, count: "exact" }).limit(1));
  }

  async cleanup() {
    const now = new Date().toISOString();
    const rl = check(
      "cleanup rate limits",
      await this.sb.from("rate_limits").delete({ count: "exact" }).lt("expires_at", now).select("key"),
    );
    const ik = check(
      "cleanup idempotency keys",
      await this.sb
        .from("idempotency_keys")
        .delete({ count: "exact" })
        .lt("created_at", new Date(Date.now() - DAY_MS).toISOString())
        .select("key"),
    );
    return { rateLimits: rl?.length ?? 0, idempotencyKeys: ik?.length ?? 0 };
  }

  media = {
    uploadUrl: async (path: string) =>
      check("media upload url", await this.sb.storage.from(MEDIA_BUCKET).createSignedUploadUrl(path))!,
    signedUrl: async (path: string, expiresInSec: number) =>
      check("media signed url", await this.sb.storage.from(MEDIA_BUCKET).createSignedUrl(path, expiresInSec))!.signedUrl,
    remove: async (paths: string[]) => {
      if (paths.length) check("media remove", await this.sb.storage.from(MEDIA_BUCKET).remove(paths));
    },
  };
}

// ---------------------------------------------------------------------------
// In memory (local development and unit tests)
// ---------------------------------------------------------------------------

export class MemoryDb implements Db {
  private orders = new Map<string, Order>();
  private seq = 1000;
  private idem = new Map<string, { orderId: string; at: number }>();
  private codes = new Map<string, CodeRecord & { usedBy?: string }>();
  private uses = new Set<string>();
  private creditMap = new Map<string, number>();
  private rate = new Map<string, { hits: number; exp: number }>();

  async nextOrderId() {
    return `GM-${++this.seq}`;
  }
  async insertOrder(o: Order) {
    if (this.orders.has(o.id)) throw new Error("duplicate order id");
    this.orders.set(o.id, structuredClone(o));
  }
  async saveOrder(o: Order) {
    this.orders.set(o.id, structuredClone(o));
  }
  async getOrder(id: string) {
    const o = this.orders.get(id);
    return o ? structuredClone(o) : null;
  }
  async listOrders(limit: number) {
    return [...this.orders.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .slice(0, limit)
      .map((o) => structuredClone(o));
  }
  async orderIdsByEmail(email: string) {
    return [...this.orders.values()].filter((o) => o.buyer.email === email).map((o) => o.id);
  }
  async orderIdsByPhone(key: string) {
    if (!key) return [];
    return [...this.orders.values()].filter((o) => phoneKey(o.buyer.phone) === key).map((o) => o.id);
  }
  async idempotentOrderId(key: string) {
    const e = this.idem.get(key);
    return e && Date.now() - e.at < DAY_MS ? e.orderId : null;
  }
  async claimIdempotencyKey(key: string, orderId: string) {
    const existing = await this.idempotentOrderId(key);
    if (existing) return existing;
    this.idem.set(key, { orderId, at: Date.now() });
    return orderId;
  }
  async getCode(code: string) {
    const c = this.codes.get(code);
    if (!c) return null;
    const { usedBy: _usedBy, ...rec } = c;
    void _usedBy;
    return structuredClone(rec);
  }
  async insertCode(rec: CodeRecord): Promise<InsertCodeResult> {
    if (this.codes.has(rec.code)) return "code_taken";
    if (rec.type === "REFERRAL" && (await this.referralCodeOf(rec.ownerEmail!))) return "owner_has_code";
    this.codes.set(rec.code, structuredClone(rec));
    return "ok";
  }
  async referralCodeOf(email: string) {
    return [...this.codes.values()].find((c) => c.type === "REFERRAL" && c.ownerEmail === email)?.code ?? null;
  }
  async passCodeUsed(code: string) {
    return Boolean(this.codes.get(code)?.usedBy);
  }
  async claimPassCode(code: string, orderId: string) {
    const c = this.codes.get(code);
    if (!c || c.type !== "PASS_IT_ON" || c.usedBy) return false;
    if (c.expiresAt && new Date(c.expiresAt) <= new Date()) return false;
    c.usedBy = orderId;
    return true;
  }
  async addReferralUse(code: string, orderId: string) {
    this.uses.add(`${code}|${orderId}`);
  }
  async addCredit(email: string) {
    this.creditMap.set(email, (this.creditMap.get(email) ?? 0) + 1);
  }
  async spendCredit(email: string) {
    const n = this.creditMap.get(email) ?? 0;
    if (n <= 0) return false;
    this.creditMap.set(email, n - 1);
    return true;
  }
  async credits(email: string) {
    return this.creditMap.get(email) ?? 0;
  }
  /** Limited-edition totals start from the catalog, like the database migration seeds them. */
  private editionTotals = new Map(BOXES.filter((b) => b.limited).map((b) => [b.id as string, b.limited!.total]));
  /** boxId → (number → orderId) */
  private editionTaken = new Map<string, Map<number, string>>();
  async claimEdition(boxId: string, orderId: string, quantity: number, preferred?: number) {
    const total = this.editionTotals.get(boxId);
    if (total === undefined) throw new Error(`unknown limited edition ${boxId}`);
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error("quantity must be at least 1");
    const taken = this.editionTaken.get(boxId) ?? new Map<number, string>();
    this.editionTaken.set(boxId, taken);
    const mine = [...taken].filter(([, o]) => o === orderId).map(([n]) => n).sort((a, b) => a - b);
    if (mine.length) return mine;
    const free: number[] = [];
    // The preferred number first when it exists and is free, then the lowest free ones.
    if (preferred && Number.isInteger(preferred) && preferred >= 1 && preferred <= total && !taken.has(preferred)) free.push(preferred);
    for (let n = 1; n <= total && free.length < quantity; n++) if (!taken.has(n) && !free.includes(n)) free.push(n);
    if (free.length < quantity) return null;
    for (const n of free) taken.set(n, orderId);
    return free.sort((a, b) => a - b);
  }
  async editionTakenNumbers(boxId: string) {
    return [...(this.editionTaken.get(boxId)?.keys() ?? [])].sort((a, b) => a - b);
  }
  private adventCodes = new Map<string, AdventCodeRecord>();
  /** key → order ids, in claim order. */
  private adventUses = new Map<string, string[]>();
  async getAdventCode(code: string) {
    const c = this.adventCodes.get(code);
    return c ? structuredClone(c) : null;
  }
  async insertAdventCode(rec: AdventCodeRecord) {
    if (this.adventCodes.has(rec.code)) return false;
    this.adventCodes.set(rec.code, structuredClone(rec));
    return true;
  }
  async listAdventCodes(limit: number) {
    return [...this.adventCodes.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((c) => ({ ...structuredClone(c), uses: this.adventUses.get(adventCodeKey(c.code))?.length ?? 0 }));
  }
  // Synchronous inside, so concurrent calls can never both take the last place (like the SQL
  // function, which locks the key's row).
  async claimAdventUse(key: string, orderId: string, limit: number | null) {
    const uses = this.adventUses.get(key) ?? [];
    this.adventUses.set(key, uses);
    if (uses.includes(orderId)) return true;
    if (limit !== null && uses.length >= limit) return false;
    uses.push(orderId);
    return true;
  }
  async adventUseCount(key: string) {
    return this.adventUses.get(key)?.length ?? 0;
  }
  async releaseEdition(boxId: string, orderId: string) {
    const taken = this.editionTaken.get(boxId);
    let n = 0;
    for (const [num, o] of taken ?? []) if (o === orderId && taken!.delete(num)) n++;
    return n;
  }
  async editionStock(boxId: string) {
    const total = this.editionTotals.get(boxId);
    if (total === undefined) throw new Error(`unknown limited edition ${boxId}`);
    return { total, remaining: Math.max(0, total - (this.editionTaken.get(boxId)?.size ?? 0)) };
  }
  async rateHit(key: string, windowSec: number) {
    const now = Date.now();
    const e = this.rate.get(key);
    if (!e || e.exp < now) {
      this.rate.set(key, { hits: 1, exp: now + windowSec * 1000 });
      return 1;
    }
    return ++e.hits;
  }
  private messages = new Map<string, Message>();
  async insertMessage(m: Message) {
    this.messages.set(m.id, structuredClone(m));
  }
  async saveMessage(m: Message) {
    this.messages.set(m.id, structuredClone(m));
  }
  async getMessage(id: string) {
    const m = this.messages.get(id);
    return m ? structuredClone(m) : null;
  }
  async messagesForOrder(orderId: string) {
    return [...this.messages.values()]
      .filter((m) => m.orderId === orderId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => structuredClone(m));
  }
  async deleteMessage(id: string) {
    this.messages.delete(id);
  }
  async expiredMessages(now: Date) {
    return [...this.messages.values()].filter((m) => m.deleteAfter && new Date(m.deleteAfter) < now).map((m) => structuredClone(m));
  }
  async unrevealedMessages() {
    return [...this.messages.values()].filter((m) => !m.revealedAt).map((m) => structuredClone(m));
  }
  async ping() {}
  async cleanup() {
    const now = Date.now();
    let rateLimits = 0;
    let idempotencyKeys = 0;
    for (const [k, v] of this.rate) if (v.exp < now && this.rate.delete(k)) rateLimits++;
    for (const [k, v] of this.idem) if (now - v.at >= DAY_MS && this.idem.delete(k)) idempotencyKeys++;
    return { rateLimits, idempotencyKeys };
  }
  media = {
    uploadUrl: async (): Promise<{ signedUrl: string; token: string; path: string }> => {
      throw new StoreUnavailableError();
    },
    signedUrl: async (): Promise<string> => {
      throw new StoreUnavailableError();
    },
    remove: async () => {},
  };
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

const g = globalThis as unknown as { __giftmeDb?: Db };

const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

export function dbConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && serviceKey());
}

export function db(): Db {
  if (g.__giftmeDb) return g.__giftmeDb;
  if (dbConfigured()) {
    g.__giftmeDb = new SupabaseDb(
      createClient(process.env.SUPABASE_URL!, serviceKey()!, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }),
    );
  } else if (process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview") {
    // Never keep orders in memory on Vercel: they would vanish between requests.
    throw new StoreUnavailableError();
  } else {
    g.__giftmeDb = new MemoryDb();
  }
  return g.__giftmeDb;
}

/** Tests inject their own implementation. */
export function setDb(impl: Db | undefined) {
  g.__giftmeDb = impl;
}
