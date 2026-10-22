import path from "node:path";

import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, signIn, SUPER, TOSTII } from "./helpers";

const fixture = path.join(__dirname, "fixtures", "nota.png");

test.describe.configure({ mode: "serial" });

// Kasus uji wajib 8 lewat layar: satu nota berisi barang untuk Pusat dan Tostii.
test("Super Admin mencatat pembelian untuk dua gudang dengan foto nota", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  // Form harus sudah aktif di browser sebelum file dipilih.
  await page.waitForLoadState("networkidle");

  await page.locator("#receipt-files").setInputFiles(fixture);
  await page.getByLabel("Nominal nota 1").fill("1.250.000");

  await page
    .getByLabel("Barang baris 1", { exact: true })
    .selectOption({ label: "Gula pasir (kg)" });
  await page.getByLabel("Gudang tujuan baris 1").selectOption({ label: "Pusat" });
  await page.getByLabel("Jumlah baris 1").fill("50");
  await page.getByRole("button", { name: "Tambah barang" }).click();
  await page.getByLabel("Barang baris 2", { exact: true }).selectOption({ label: "UHT (liter)" });
  await page.getByLabel("Gudang tujuan baris 2").selectOption({ label: "Tostii" });
  await page.getByLabel("Jumlah baris 2").fill("12");

  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Masuk ke Pusat");
  await expect(confirm).toContainText("Masuk ke Tostii");
  await confirm.getByRole("button", { name: "Ya, simpan" }).click();

  await expect(
    page.getByText("Pembelian tersimpan. Stok gudang tujuan sudah bertambah."),
  ).toBeVisible();
  await expect(page.getByText("Rp 1.250.000").first()).toBeVisible();
  // Foto nota bisa dibuka Super Admin.
  const image = page.getByRole("img", { name: /Nota/ });
  await expect(image).toBeVisible();
  const src = await image.getAttribute("src");
  const response = await page.request.get(src!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\//);
});

test("pembelian tanpa foto nota tidak bisa disimpan", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  await page.getByLabel("Barang baris 1", { exact: true }).selectOption({ label: "Telur (pcs)" });
  await page.getByLabel("Gudang tujuan baris 1").selectOption({ label: "Pusat" });
  await page.getByLabel("Jumlah baris 1").fill("30");
  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  await expect(page.getByText("Tambahkan minimal satu foto nota.")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});

test("admin outlet tidak bisa membuka pembelian maupun foto nota", async ({ page }) => {
  await signIn(page, TOSTII);
  await page.goto("/super/stock/purchases");
  await expect(page).toHaveURL(/\/outlet\/home$/);
  const response = await page.request.get("/api/receipts/1");
  expect(response.status()).toBe(403);
});

test("halaman pembelian tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const target of ["/super/stock/purchases", "/super/stock/purchases/new"]) {
    await page.goto(target);
    await expectNoHorizontalScroll(page);
  }
});
