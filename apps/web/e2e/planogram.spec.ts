import { expect, test, type Page } from "@playwright/test";

async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

test("planogram: fill a position and the shelf count changes", async ({ page }) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Planogram", exact: true }).click();
  await expect(page.locator(".nav__item.is-active")).toHaveText("Planogram");

  // The demo opens on Fridge 1, which holds the Coca-Cola range.
  const fridgeOne = page.locator(".planogram__shelves");
  await expect(fridgeOne.locator(".shelf").first()).toContainText("Coca-Cola Original");
  await expect(fridgeOne.locator(".shelf__label").first()).toHaveText("Shelf 1 · 1 facing");

  // An empty position opens the picker.
  await page.getByRole("button", { name: "Add to shelf 1 position 2" }).click();
  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("Shelf 1 · Position 2");

  await sheet.getByRole("button", { name: /Clover Full Cream Milk/ }).click();
  await sheet.getByLabel("Facings").selectOption("3");
  await sheet.getByRole("button", { name: "Save position" }).click();

  const row = fridgeOne.locator(".shelf").first();
  await expect(row.getByRole("button", { name: /Clover Full Cream Milk/ })).toHaveCount(1);
  await expect(row.locator(".shelf__label")).toHaveText("Shelf 1 · 4 facings");

  // The block opens again, and the bin clears it.
  await row.getByRole("button", { name: /Clover Full Cream Milk/ }).click();
  await page.locator(".sheet").getByRole("button", { name: "Clear this position" }).click();
  await expect(row.getByRole("button", { name: /Clover Full Cream Milk/ })).toHaveCount(0);
  await expect(row.locator(".shelf__label")).toHaveText("Shelf 1 · 1 facing");
});
