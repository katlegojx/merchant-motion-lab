import { describe, expect, it } from "vitest";

import type { MarkdownRecord, Product } from "../data/types";
import type { CountSave } from "../lib/saves";
import { savedThisWeek } from "./saved";

/** Friday 11 Dec 2026; the week starts Monday 7 Dec 2026, 00:00 UTC. */
const NOW = new Date("2026-12-11T10:00:00.000Z");

function product(overrides: Partial<Product> = {}): Product {
  return {
    schemaVersion: 6,
    createdBy: "uid_owner",
    createdAt: "2026-12-01T06:00:00.000Z",
    updatedAt: "2026-12-01T06:00:00.000Z",
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 4,
    buy: 15.99,
    sell: 21.99,
    expiry: "2026-12-12",
    note: "",
    id: "p1",
    ...overrides,
  };
}

function save(overrides: Partial<CountSave> = {}): CountSave {
  return {
    at: "2026-12-08T09:00:00.000Z",
    productId: "p1",
    name: "Clover Full Cream Milk",
    before: 6,
    after: 4,
    buy: 10,
    expiry: "2026-12-12",
    ...overrides,
  };
}

function markdown(overrides: Partial<MarkdownRecord> = {}): MarkdownRecord {
  return {
    id: "p1",
    productId: "p1",
    oldSell: 20,
    newSell: 15,
    at: "2026-12-08T09:00:00.000Z",
    createdBy: "uid_owner",
    ...overrides,
  };
}

describe("saved this week", () => {
  it("adds money marked down to money sold before its date", () => {
    const figure = savedThisWeek({
      products: [product()],
      markdowns: [markdown()],
      // Three saves of 2 units at R10 cost: R60.
      // The markdown cut R5 off 4 units: R20.
      saves: [save(), save(), save({ productId: "p2" })],
      now: NOW,
    });

    expect(figure.enough).toBe(true);
    expect(figure.value).toBe(80);
    expect(figure.counts).toBe(3);
    expect(figure.markdowns).toBe(1);
  });

  it("leaves last week out of this week's figure", () => {
    const figure = savedThisWeek({
      products: [product()],
      markdowns: [markdown({ at: "2026-12-04T09:00:00.000Z" })],
      saves: [
        save({ at: "2026-12-04T09:00:00.000Z" }),
        save(),
        save(),
        save(),
      ],
      now: NOW,
    });

    expect(figure.counts).toBe(3);
    expect(figure.markdowns).toBe(0);
    expect(figure.value).toBe(60);
  });

  it("shows no figure when there are too few counts", () => {
    const figure = savedThisWeek({
      products: [product()],
      markdowns: [markdown()],
      saves: [save(), save()],
      now: NOW,
    });

    expect(figure.enough).toBe(false);
    expect(figure.stillNeeded).toBe(1);
  });

  it("does not count units added to the shelf as money saved", () => {
    const figure = savedThisWeek({
      products: [product()],
      markdowns: [],
      saves: [
        save({ before: 2, after: 6 }),
        save({ before: 2, after: 6 }),
        save({ before: 2, after: 6 }),
      ],
      now: NOW,
    });

    expect(figure.enough).toBe(true);
    expect(figure.value).toBe(0);
  });

  it("does not count a line with no date as sold before its date", () => {
    const figure = savedThisWeek({
      products: [product()],
      markdowns: [],
      saves: [
        save({ expiry: "" }),
        save({ expiry: "" }),
        save({ expiry: "" }),
      ],
      now: NOW,
    });

    expect(figure.value).toBe(0);
  });
});
