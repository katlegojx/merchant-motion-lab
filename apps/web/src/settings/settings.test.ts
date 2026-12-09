import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS, readSettings } from "./settings";

describe("readSettings", () => {
  it("gives the defaults for nothing stored", () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps a value the person really picked", () => {
    const settings = readSettings({
      appearance: { mode: "dark", scheme: "calm", textSize: "large" },
    });
    expect(settings.appearance.mode).toBe("dark");
    expect(settings.appearance.scheme).toBe("calm");
    expect(settings.appearance.textSize).toBe("large");
    // Untouched keys fall back, so an older stored blob still works.
    expect(settings.appearance.density).toBe(DEFAULT_SETTINGS.appearance.density);
  });

  it("rejects a value that is not one of the choices", () => {
    const settings = readSettings({
      appearance: { mode: "sepia", scheme: "purple", density: "huge" },
    });
    expect(settings.appearance.mode).toBe(DEFAULT_SETTINGS.appearance.mode);
    expect(settings.appearance.scheme).toBe(DEFAULT_SETTINGS.appearance.scheme);
    expect(settings.appearance.density).toBe(
      DEFAULT_SETTINGS.appearance.density,
    );
  });

  it("keeps the shop numbers whole and never negative", () => {
    const settings = readSettings({
      shop: { lowStockUnits: -4, urgentDays: 3.6 },
    });
    expect(settings.shop.lowStockUnits).toBe(0);
    expect(settings.shop.urgentDays).toBe(4);
  });

  it("keeps a reminder time only when it is a time", () => {
    expect(readSettings({ notifications: { reminderTime: "7am" } }).notifications.reminderTime).toBe(
      DEFAULT_SETTINGS.notifications.reminderTime,
    );
    expect(readSettings({ notifications: { reminderTime: "06:15" } }).notifications.reminderTime).toBe(
      "06:15",
    );
  });
});
