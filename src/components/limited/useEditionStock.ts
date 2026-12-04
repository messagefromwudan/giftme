"use client";

import { useSyncExternalStore } from "react";
import { getBox } from "@/lib/catalog";
import { editionView, type EditionView } from "./state";
import { useChisinauToday } from "../advent/useChisinauToday";

export type EditionStock = { boxId: string; total: number; remaining: number; free?: number[] };

// One request per page view, shared by every component that shows the stock (card, banner, box
// page), refreshed when the tab becomes visible again. Display only: the server checks the order.

type Snapshot = { stocks: EditionStock[] | null; failed: boolean };
const INITIAL: Snapshot = { stocks: null, failed: false };
let current: Snapshot = INITIAL;
let inflight: Promise<void> | null = null;
let fetchedAt = 0;
const listeners = new Set<() => void>();

function load(force = false) {
  if (inflight || (!force && fetchedAt && Date.now() - fetchedAt < 15_000)) return;
  inflight = fetch("/api/stock", { headers: { Accept: "application/json" } })
    .then(async (res) => {
      const body = await res.json();
      if (!res.ok || !Array.isArray(body.editions)) throw new Error(body.error ?? "STOCK");
      current = { stocks: body.editions, failed: false };
    })
    .catch(() => {
      current = { stocks: current.stocks, failed: current.stocks === null };
    })
    .finally(() => {
      inflight = null;
      fetchedAt = Date.now();
      listeners.forEach((l) => l());
    });
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  load();
  const onVisible = () => document.visibilityState === "visible" && load();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    listeners.delete(onChange);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
const noSubscribe = () => () => {};

/**
 * State of one limited-edition box in the browser:
 * - "loading" (before hydration or while the stock is fetched), "unknown" (the stock couldn't be read),
 * - "closed" (past its last day, Chișinău date), "soldout", or "open" with what's left.
 * Boxes that aren't limited editions are always "open".
 */
export function useEdition(boxId: string): EditionView {
  const box = getBox(boxId);
  const limited = Boolean(box?.limited);
  const today = useChisinauToday();
  const snap = useSyncExternalStore(limited ? subscribe : noSubscribe, () => current, () => INITIAL);

  if (!box) return { state: "open", remaining: null, total: null } satisfies EditionView;
  return editionView(box, today, snap.stocks?.find((s) => s.boxId === box.id) ?? null, snap.failed);
}

/** The numbers of a limited edition still free (Advent 16.12: "pick your number"); null while loading. */
export function useEditionFreeNumbers(boxId: string | null): number[] | null {
  const snap = useSyncExternalStore(boxId ? subscribe : noSubscribe, () => current, () => INITIAL);
  return boxId ? (snap.stocks?.find((s) => s.boxId === boxId)?.free ?? null) : null;
}
