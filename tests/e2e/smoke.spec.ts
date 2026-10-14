import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll } from "./helpers";

test("halaman pertama mengarah ke login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Masuk" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("halaman yang butuh login mengalihkan ke /login", async ({ page }) => {
  for (const path of ["/super/dashboard", "/super/master/items", "/outlet/home"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});
