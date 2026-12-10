import { describe, expect, it } from "vitest";

import {
  clearSlot,
  emptyPlanogram,
  normalisePlan,
  setSlot,
  shelfFacings,
  slotAt,
} from "./plan";

const milk = {
  shelf: 2,
  position: 3,
  productId: "p1",
  name: "Clover Full Cream Milk",
  size: "1L",
  facings: 2,
  unitsPerFacing: 6,
};

describe("planogram rules", () => {
  it("fills a position and reads it back", () => {
    const plan = setSlot(emptyPlanogram(), 1, milk);
    const fridge = plan.fridges[0];

    expect(slotAt(fridge!, 2, 3)).toMatchObject({
      name: "Clover Full Cream Milk",
      facings: 2,
    });
    // The other seven fridges stay empty.
    expect(plan.fridges[1]?.slots).toHaveLength(0);
  });

  it("clears one position and leaves its neighbours alone", () => {
    const filled = setSlot(
      setSlot(emptyPlanogram(), 1, milk),
      1,
      { ...milk, position: 4, name: "Albany Bread" },
    );
    const cleared = clearSlot(filled, 1, 2, 3);

    expect(slotAt(cleared.fridges[0]!, 2, 3)).toBeUndefined();
    expect(slotAt(cleared.fridges[0]!, 2, 4)?.name).toBe("Albany Bread");
  });

  it("counts the facings on each shelf", () => {
    let plan = setSlot(emptyPlanogram(), 1, milk);
    plan = setSlot(plan, 1, { ...milk, position: 5, facings: 3 });
    plan = setSlot(plan, 1, { ...milk, shelf: 3, position: 1, facings: 4 });

    const fridge = plan.fridges[0]!;
    expect(shelfFacings(fridge, 2)).toBe(5);
    expect(shelfFacings(fridge, 3)).toBe(4);
    expect(shelfFacings(fridge, 1)).toBe(0);
  });

  it("drops a stored position outside the fridge", () => {
    const plan = normalisePlan({
      fridges: [{ id: 1, name: "DAIRY", slots: [{ ...milk, shelf: 9 }] }],
    });

    expect(plan.fridges[0]?.name).toBe("DAIRY");
    expect(plan.fridges[0]?.slots).toHaveLength(0);
    expect(plan.fridges).toHaveLength(8);
  });
});
