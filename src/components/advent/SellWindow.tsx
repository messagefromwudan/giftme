"use client";

import type { ReactNode } from "react";
import { boxOnSaleOn, getBox } from "@/lib/catalog";
import { useChisinauToday } from "./useChisinauToday";

// A box with sellOn (the Advent "Cutia mister", GM-11) is shown and orderable only on its days,
// Chișinău date, read in the browser so the pages stay static. Every other box renders as usual.
// Display only: the server refuses the box on any other day (NOT_ON_SALE).

export function SellWindow({ boxId, children, fallback = null }: { boxId: string; children: ReactNode; fallback?: ReactNode }) {
  const today = useChisinauToday();
  const box = getBox(boxId);
  if (!box?.sellOn) return children;
  if (today === null) return null;
  return boxOnSaleOn(box, today) ? children : fallback;
}
