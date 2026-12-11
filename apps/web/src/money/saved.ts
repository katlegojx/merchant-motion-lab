import { daysUntil } from "@refiner/contract";

import type { MarkdownRecord, Product } from "../data/types";
import { countSavesThisWeek, type CountSave } from "../lib/saves";
import { startOfWeek } from "./waste";

/** Three saves is the smallest week that can support a figure. */
export const MIN_COUNTS_FOR_FIGURE = 3;

export type SavedFigure = {
  /** False when there are too few counts: show the "not enough data" line. */
  enough: boolean;
  /** Money marked down plus money sold before its date, this week. */
  value: number;
  counts: number;
  markdowns: number;
  /** Counts still needed before a figure can be shown. */
  stillNeeded: number;
};

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * The one money number: what the shop kept this week.
 *
 * Only figures the app already records are used, never a guess:
 * - money marked down: the price cut on each marked-down line, times the units
 *   on the shelf (the markdown record keeps both prices).
 * - money sold before its date: units that left the shelf in a saved count on a
 *   line that was inside the warning window, valued at cost. That is stock that
 *   moved before it had to be pulled.
 *
 * A week with fewer than three counts has too little data for a figure.
 */
export function savedThisWeek({
  products,
  markdowns,
  saves,
  now,
}: {
  products: readonly Product[];
  markdowns: readonly MarkdownRecord[];
  saves: readonly CountSave[];
  now: Date;
}): SavedFigure {
  const from = startOfWeek(now).getTime();
  const weekSaves = countSavesThisWeek(saves, now);
  const weekMarkdowns = markdowns.filter((markdown) => {
    const at = Date.parse(markdown.at);
    return Number.isFinite(at) && at >= from;
  });

  let markedDown = 0;
  for (const markdown of weekMarkdowns) {
    const product = products.find((entry) => entry.id === markdown.productId);
    if (!product) continue;
    const cut = markdown.oldSell - markdown.newSell;
    if (cut > 0) markedDown += cut * product.qty;
  }

  let soldBeforeDate = 0;
  for (const save of weekSaves) {
    const removed = save.before - save.after;
    if (removed <= 0) continue;
    const days = daysUntil(save.expiry, new Date(save.at));
    if (days === null) continue;
    // Today up to the warning window: it left the shelf while still sellable.
    if (days < 0) continue;
    soldBeforeDate += removed * Math.max(0, save.buy);
  }

  const counts = weekSaves.length;
  const enough = counts >= MIN_COUNTS_FOR_FIGURE;

  return {
    enough,
    value: round2(markedDown + soldBeforeDate),
    counts,
    markdowns: weekMarkdowns.length,
    stillNeeded: Math.max(0, MIN_COUNTS_FOR_FIGURE - counts),
  };
}
