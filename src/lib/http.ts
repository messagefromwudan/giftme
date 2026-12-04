import "server-only";
import { QuoteError } from "./pricing";
import { OrderError, type Order } from "./orders";
import { StoreUnavailableError } from "./db";
import { editionLabel } from "./catalog";
import { STATUS_LABEL } from "./orders";

export const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Public agent endpoints may be called from any origin (no cookies are ever used there). */
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key, Mcp-Protocol-Version, Mcp-Session-Id, Accept",
  "Access-Control-Max-Age": "86400",
};

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export function withCors(res: Response) {
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

export const tooMany = (retryAfter: number) =>
  json({ error: "RATE_LIMITED", message: "Too many requests, try again later" }, 429, {
    "Retry-After": String(retryAfter),
  });

export async function readJson(req: Request, maxBytes = 20_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new OrderError("TOO_LARGE", "Request body too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new OrderError("INVALID_JSON", "Body must be JSON");
  }
}

/** Maps known errors to clean JSON responses; anything else is a 500 without internals. */
export function errorResponse(e: unknown) {
  if (e instanceof QuoteError) return json({ error: e.code, message: e.message }, 400);
  if (e instanceof OrderError) return json({ error: e.code, message: e.message, details: e.details }, 400);
  if (e instanceof StoreUnavailableError)
    return json({ error: "STORE_UNAVAILABLE", message: "Ordering is temporarily unavailable" }, 503);
  console.error(e);
  return json({ error: "SERVER_ERROR", message: "Something went wrong" }, 500);
}

/** What a customer (or their agent) may see about an order: no token, phone or full address. */
export function publicOrder(o: Order) {
  return {
    id: o.id,
    simulated: o.simulated,
    status: o.status,
    statusLabel: STATUS_LABEL[o.status][o.lang],
    createdAt: o.createdAt,
    history: o.history.map((h) => ({ status: h.status, at: h.at })),
    recipient: o.recipient.name,
    delivery: { date: o.delivery.date, zone: o.delivery.zone, city: o.delivery.city },
    payment: o.payment,
    quote: o.quote,
    code: o.code && { code: o.code.code, applied: o.code.applied },
    customGift: o.customGift && { idea: o.customGift.idea, status: o.customGift.status, amount: o.customGift.amount },
    referralCode: o.referralCode,
    charity: o.charity === true,
    /** Limited editions: the numbers printed on the boxes, e.g. ["Nr. 07/50"]. */
    editions: (o.editions ?? []).map((e) => ({ boxId: e.boxId, numbers: e.numbers, total: e.total, labels: e.numbers.map((n) => editionLabel(n, e.total)) })),
    /** December Advent: the gift code this order earned (single use, for a later period). */
    adventVoucher: o.advent?.voucher,
    lang: o.lang,
  };
}
