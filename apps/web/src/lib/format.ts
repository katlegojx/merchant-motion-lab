import { daysUntil, formatMoney as formatMoneyIn, shelfPolicy } from "@refiner/contract";

export type Tone = "danger" | "warn" | "soon" | "ok" | "muted";

export type ExpiryBadge = { tone: Tone; label: string };

/**
 * The store's own money. Everything the UI shows as money goes through here,
 * so a store that trades in dollars never sees a rand sign.
 */
export function formatMoney(value: number, currency: string): string {
  return formatMoneyIn(value, currency);
}

/**
 * The one place a shelf date becomes a colour and words, so the row dot, the
 * dashboard figure and the freshness strip never disagree:
 * red for today and tomorrow, amber for this week, green for fine.
 */
export function describeExpiry(expiry: string, now: Date): ExpiryBadge {
  const days = daysUntil(expiry, now);
  if (days === null) return { tone: "muted", label: "NO DATE" };
  if (days < 0) return { tone: "danger", label: `EXPIRED ${String(Math.abs(days))}D` };
  if (days === 0) return { tone: "danger", label: "TODAY" };
  if (days === 1) return { tone: "danger", label: "TOMORROW" };
  if (days <= shelfPolicy.soonDays) {
    return { tone: "warn", label: `${String(days)}D LEFT` };
  }
  return { tone: "ok", label: `${String(days)}D` };
}

/** `2026-12-08` -> `8 Dec`. Locale-free so the table stays aligned. */
export function shortDate(isoDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!match) return isoDay;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = Number(match[2] ?? 1) - 1;
  return `${String(Number(match[3]))} ${months[month] ?? "?"}`;
}
