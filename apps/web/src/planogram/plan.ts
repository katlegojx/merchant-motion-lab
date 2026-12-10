/**
 * The planogram rules.
 *
 * A shop has eight fridges. Each fridge has seven shelves, numbered from the
 * top, and each shelf has eight positions. One position holds one product, or
 * nothing. These rules are pure: the panel and the data layer both use them, so
 * a stored plan can never hold a shelf 9 or nine facings.
 */

export const FRIDGE_COUNT = 8;
export const SHELF_COUNT = 7;
export const POSITION_COUNT = 8;
export const MAX_FACINGS = 8;

/** One product in one position. The name and size are copied on purpose: the
 * block still reads right after the stock line is deleted. */
export type PlanSlot = {
  shelf: number;
  position: number;
  productId: string;
  name: string;
  size: string;
  /** How many facings the block takes, 1 to 8. */
  facings: number;
  /** How many units stand behind one facing. */
  unitsPerFacing: number;
};

export type PlanFridge = {
  id: number;
  name: string;
  slots: PlanSlot[];
};

export type Planogram = { fridges: PlanFridge[] };

/** The colour family of a product, guessed from its name. */
export type Category =
  | "drinks"
  | "dairy"
  | "bakery"
  | "produce"
  | "household"
  | "other";

const CATEGORY_WORDS: { category: Category; words: string[] }[] = [
  {
    category: "drinks",
    words: ["coke", "cola", "fanta", "sprite", "pepsi", "juice", "water", "drink", "soda", "tonic", "energade", "powerade"],
  },
  {
    category: "dairy",
    words: ["milk", "cream", "yoghurt", "yogurt", "cheese", "butter", "amasi"],
  },
  {
    category: "bakery",
    words: ["bread", "roll", "bun", "rusk", "cake", "muffin", "vetkoek"],
  },
  {
    category: "household",
    words: ["soap", "dish", "wash", "clean", "bleach", "wood", "filler", "paint", "tissue", "candle", "matches"],
  },
  {
    category: "produce",
    words: ["apple", "banana", "orange", "tomato", "potato", "onion", "carrot", "lettuce", "spinach", "fruit", "veg"],
  },
];

export function categoryOf(name: string): Category {
  const lower = name.toLowerCase();
  for (const entry of CATEGORY_WORDS) {
    if (entry.words.some((word) => lower.includes(word))) return entry.category;
  }
  return "other";
}

export function defaultFridgeName(id: number): string {
  return `Fridge ${String(id)}`;
}

export function emptyPlanogram(): Planogram {
  return {
    fridges: Array.from({ length: FRIDGE_COUNT }, (_, index) => ({
      id: index + 1,
      name: defaultFridgeName(index + 1),
      slots: [],
    })),
  };
}

function whole(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

export function clampFacings(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_FACINGS, Math.max(1, Math.floor(value)));
}

export function clampUnits(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(999, Math.max(1, Math.floor(value)));
}

function cleanSlot(raw: unknown): PlanSlot | null {
  if (typeof raw !== "object" || raw === null) return null;
  const slot = raw as Partial<PlanSlot>;
  const shelf = whole(slot.shelf, 0);
  const position = whole(slot.position, 0);
  const name = typeof slot.name === "string" ? slot.name.trim().slice(0, 120) : "";
  if (shelf < 1 || shelf > SHELF_COUNT) return null;
  if (position < 1 || position > POSITION_COUNT) return null;
  if (name.length === 0) return null;

  return {
    shelf,
    position,
    productId: typeof slot.productId === "string" ? slot.productId : "",
    name,
    size: typeof slot.size === "string" ? slot.size.trim().slice(0, 40) : "",
    facings: clampFacings(slot.facings ?? 1),
    unitsPerFacing: clampUnits(slot.unitsPerFacing ?? 1),
  };
}

/**
 * Read a stored plan without trusting it: eight fridges, seven shelves, eight
 * positions, and nothing outside those numbers survives.
 */
export function normalisePlan(raw: unknown): Planogram {
  const source = (raw ?? {}) as { fridges?: unknown };
  const stored = Array.isArray(source.fridges) ? source.fridges : [];

  const fridges = Array.from({ length: FRIDGE_COUNT }, (_, index) => {
    const id = index + 1;
    const found = stored.find(
      (entry) => typeof entry === "object" && entry !== null && (entry as { id?: unknown }).id === id,
    ) as Partial<PlanFridge> | undefined;

    const name =
      typeof found?.name === "string" && found.name.trim().length > 0
        ? found.name.trim().slice(0, 40)
        : defaultFridgeName(id);

    const seen = new Map<string, PlanSlot>();
    for (const rawSlot of Array.isArray(found?.slots) ? found.slots : []) {
      const slot = cleanSlot(rawSlot);
      if (slot) seen.set(`${String(slot.shelf)}:${String(slot.position)}`, slot);
    }

    return {
      id,
      name,
      slots: [...seen.values()].sort(
        (a, b) => a.shelf - b.shelf || a.position - b.position,
      ),
    };
  });

  return { fridges };
}

export function slotAt(
  fridge: PlanFridge,
  shelf: number,
  position: number,
): PlanSlot | undefined {
  return fridge.slots.find(
    (entry) => entry.shelf === shelf && entry.position === position,
  );
}

/** Put one product in one position, on top of whatever was there. */
export function setSlot(plan: Planogram, fridgeId: number, slot: PlanSlot): Planogram {
  const clean = cleanSlot(slot);
  if (!clean) return plan;
  return {
    fridges: plan.fridges.map((fridge) =>
      fridge.id === fridgeId
        ? {
            ...fridge,
            slots: [
              ...fridge.slots.filter(
                (entry) =>
                  entry.shelf !== clean.shelf || entry.position !== clean.position,
              ),
              clean,
            ].sort((a, b) => a.shelf - b.shelf || a.position - b.position),
          }
        : fridge,
    ),
  };
}

/** Empty one position. The rest of the fridge does not move. */
export function clearSlot(
  plan: Planogram,
  fridgeId: number,
  shelf: number,
  position: number,
): Planogram {
  return {
    fridges: plan.fridges.map((fridge) =>
      fridge.id === fridgeId
        ? {
            ...fridge,
            slots: fridge.slots.filter(
              (entry) => entry.shelf !== shelf || entry.position !== position,
            ),
          }
        : fridge,
    ),
  };
}

export function renameFridge(
  plan: Planogram,
  fridgeId: number,
  name: string,
): Planogram {
  const clean = name.trim().slice(0, 40);
  return {
    fridges: plan.fridges.map((fridge) =>
      fridge.id === fridgeId
        ? { ...fridge, name: clean.length > 0 ? clean : defaultFridgeName(fridge.id) }
        : fridge,
    ),
  };
}

/** Total facings on one shelf, the number under the row. */
export function shelfFacings(fridge: PlanFridge, shelf: number): number {
  return fridge.slots
    .filter((slot) => slot.shelf === shelf)
    .reduce((sum, slot) => sum + slot.facings, 0);
}
