import {
  createStoreProduct,
  normaliseProductInput,
  type ProductInput,
} from "@refiner/contract";

import type { Product } from "./types";

/**
 * One row of public.products. The table is fixed: the app maps onto it and
 * never adds a column.
 */
export type ProductRow = {
  id: string;
  name: string;
  barcode: string | null;
  quantity: number;
  expiry_date: string | null;
  status: string | null;
  size: string | null;
  created_by: string | null;
  updated_by: string | null;
};

/** A line the shop has cleared. The row stays, the shelf does not show it. */
export const CLOUD_STATUS_REMOVED = "removed";

/**
 * The columns the app writes on insert and update. There is no store_id: the
 * table fills it from the signed-in person's shop.
 */
export function rowFields(input: ProductInput) {
  return {
    name: input.name,
    barcode: input.barcode,
    quantity: input.qty,
    expiry_date: input.expiry,
    size: input.size,
  };
}

/** A cloud row as a shelf line, or null when the line is cleared. */
export function rowToProduct(row: ProductRow): Product | null {
  if (row.status === CLOUD_STATUS_REMOVED) return null;
  if (!row.name || !row.name.trim()) return null;

  const document = createStoreProduct(
    normaliseProductInput({
      barcode: row.barcode ?? "",
      name: row.name,
      size: row.size ?? "",
      // The table has no money or category columns yet.
      category: "",
      qty: row.quantity ?? 0,
      buy: 0,
      sell: 0,
      expiry: row.expiry_date ?? "",
      note: "",
    }),
    { createdBy: row.created_by ?? "shop", now: new Date().toISOString() },
  );

  return { ...document, id: row.id };
}
