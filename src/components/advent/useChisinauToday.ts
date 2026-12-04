"use client";

import { useSyncExternalStore } from "react";
import { chisinauDate, chisinauDateTime } from "@/lib/catalog";

// Today's date in Chișinău (YYYY-MM-DD), read in the browser only. The server snapshot is null,
// so prerendered pages stay static and hydrate without a mismatch; the advent UI appears after
// hydration. Checked every 30 s, so an open page moves to the next door at midnight.
// Display only: the price in the cart always comes from the server.

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 30_000);
  const onVisible = () => document.visibilityState === "visible" && onChange();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const getSnapshot = () => chisinauDate(new Date());
const getServerSnapshot = () => null;

export function useChisinauToday(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const getNowSnapshot = () => chisinauDateTime(new Date());

/** Chișinău time "YYYY-MM-DDTHH:MM" (null on the server), for offers with a time window. */
export function useChisinauNow(): string | null {
  return useSyncExternalStore(subscribe, getNowSnapshot, getServerSnapshot);
}
