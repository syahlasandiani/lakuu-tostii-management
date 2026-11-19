import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test("Super Admin melihat laporan pemakaian per outlet dan per bulan", async ({
  page,
}, testInfo) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock");
  await page.getByRole("link", { name: "Pemakaian", exact: true }).click();
  await expect(page).toHaveURL(/view=usage/);

  // Gudang Pusat tidak punya rekap harian, jadi tidak punya pemakaian.
  await expect(page.getByText("Gudang Pusat tidak punya pemakaian")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Pilih lokasi" })
    .getByRole("link", { name: /Tostii/ })
    .click();
  await expect(page).toHaveURL(/warehouse=2.*view=usage|view=usage.*warehouse=2/);
  await expect(page.getByRole("heading", { name: /^Pemakaian / })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Rata-rata per hari rekap" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.waitForLoadState("networkidle");
  await page.screenshot({
    path: testInfo.outputPath("pemakaian.png"),
    fullPage: true,
    animations: "disabled",
  });

  // Bulan sebelumnya tetap di tampilan pemakaian.
  await page.getByRole("link", { name: /Bulan sebelumnya/ }).click();
  await expect(page).toHaveURL(/view=usage.*month=|month=.*view=usage/);
  await expect(page.getByRole("heading", { name: /^Pemakaian / })).toBeVisible();
});
