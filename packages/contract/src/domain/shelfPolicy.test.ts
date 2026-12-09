import { describe, expect, it } from "vitest";

import {
  isInAttentionWindow,
  isLowStock,
  shelfPolicy,
} from "./shelfPolicy.js";
import { statusFor } from "./expiry.js";

/** 2026-12-03T10:00:00Z — the same fixed clock the expiry tests use. */
const NOW = new Date("2026-12-03T10:00:00.000Z");

/** ISO day `offset` days after NOW, in UTC. */
function day(offset: number): string {
  const date = new Date(
    Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate() + offset),
  );
  return date.toISOString().slice(0, 10);
}

describe("shelfPolicy", () => {
  it("states the thresholds once", () => {
    expect(shelfPolicy).toEqual({
      urgentDays: 2,
      soonDays: 7,
      lowStockUnits: 2,
    });
  });

  it("marks a quantity at or below the line as low stock", () => {
    expect(isLowStock(shelfPolicy.lowStockUnits)).toBe(true);
    expect(isLowStock(shelfPolicy.lowStockUnits - 1)).toBe(true);
    expect(isLowStock(shelfPolicy.lowStockUnits + 1)).toBe(false);
  });

  it("keeps the attention window from today to the soon line", () => {
    expect(isInAttentionWindow(0)).toBe(true);
    expect(isInAttentionWindow(shelfPolicy.soonDays)).toBe(true);
    expect(isInAttentionWindow(shelfPolicy.soonDays + 1)).toBe(false);
    expect(isInAttentionWindow(-1)).toBe(false);
  });
});

describe("statusFor agrees with the policy", () => {
  it("switches bucket exactly where the policy says", () => {
    expect(statusFor(day(shelfPolicy.urgentDays), NOW)).toBe("urgent");
    expect(statusFor(day(shelfPolicy.urgentDays + 1), NOW)).toBe("soon");
    expect(statusFor(day(shelfPolicy.soonDays), NOW)).toBe("soon");
    expect(statusFor(day(shelfPolicy.soonDays + 1), NOW)).toBe("ok");
  });
});
