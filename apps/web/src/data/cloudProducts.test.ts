import { describe, expect, it } from "vitest";

import {
  CLOUD_STATUS_REMOVED,
  rowFields,
  rowToProduct,
  type ProductRow,
} from "./cloudProducts";

const ROW: ProductRow = {
  id: "9f1c2f3e-0000-4000-8000-000000000001",
  name: "Clover Full Cream Milk",
  barcode: "6001240100011",
  quantity: 6,
  expiry_date: "2026-12-20",
  status: "active",
  size: "1L",
  created_by: "user-1",
  updated_by: null,
};

describe("cloud products", () => {
  it("shows a row as a shelf line, and hides a cleared one", () => {
    const product = rowToProduct(ROW);
    expect(product?.id).toBe(ROW.id);
    expect(product?.name).toBe(ROW.name);
    expect(product?.qty).toBe(6);
    expect(product?.expiry).toBe("2026-12-20");
    expect(product?.size).toBe("1L");

    expect(rowToProduct({ ...ROW, status: CLOUD_STATUS_REMOVED })).toBeNull();
  });

  it("writes quantity and expiry_date, and never sends store_id", () => {
    const fields = rowFields({
      barcode: "6001240100011",
      name: "Clover Full Cream Milk",
      size: "1L",
      category: "Dairy",
      qty: 4,
      buy: 15.99,
      sell: 21.99,
      expiry: "2026-12-21",
      note: "",
    });
    expect(fields).toEqual({
      name: "Clover Full Cream Milk",
      barcode: "6001240100011",
      quantity: 4,
      expiry_date: "2026-12-21",
      size: "1L",
    });
    expect("store_id" in fields).toBe(false);
  });
});
