/**
 * The shop's shelf policy.
 *
 * One object, read by the summary, the report, the badge, the filters and the
 * labels. "2 days" and "7 days" mean the same thing everywhere because they are
 * written down here and nowhere else.
 */
export const shelfPolicy = {
  /** Days left, today included, that count as urgent. */
  urgentDays: 2,
  /** Days left, today included, that count as the attention window. */
  soonDays: 7,
  /** A quantity at or below this is low stock. */
  lowStockUnits: 2,
} as const;

export type ShelfPolicy = typeof shelfPolicy;

export function isLowStock(
  qty: number,
  policy: ShelfPolicy = shelfPolicy,
): boolean {
  return qty <= policy.lowStockUnits;
}

/** Today up to the end of the soon window. Expired lines are not included. */
export function isInAttentionWindow(
  days: number,
  policy: ShelfPolicy = shelfPolicy,
): boolean {
  return days >= 0 && days <= policy.soonDays;
}
