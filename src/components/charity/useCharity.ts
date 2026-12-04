"use client";

import { charityAllowed, charityOffered } from "@/lib/catalog";
import { useCharityChoice } from "@/lib/cart";
import { useChisinauToday } from "../advent/useChisinauToday";

/**
 * "Box Caritabil" state for a set of boxes (one box page, or the whole cart), on today's Chișinău
 * date read in the browser (null before hydration, so static pages show nothing until then).
 * - offered: the checkbox shows (an eligible box, campaign still running);
 * - allowed: the order can be a donation (every box eligible);
 * - active: the customer ticked it and it is allowed. Display only: the server re-checks.
 */
export function useCharity(boxIds: string[]) {
  const today = useChisinauToday();
  const choice = useCharityChoice();
  const allowed = charityAllowed(boxIds, today);
  return { offered: charityOffered(boxIds, today), allowed, active: choice.on && allowed, on: choice.on, set: choice.set };
}
