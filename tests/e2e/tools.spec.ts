import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER, unique } from "./helpers";

// Alat Super Admin di luar transaksi stok harian: ekspor, impor barang, dan riwayat aktivitas.
test.describe.configure({ mode: "serial" });

test("ekspor hanya untuk Super Admin", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  const response = await page.request.get("/api/export?type=purchases");
  expect(response.status()).toBe(403);
});

test("Super Admin mengunduh rekap pembelian bulanan", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /^Unduh rekap / }).click();
  expect((await download).suggestedFilename()).toMatch(/^rekap-pembelian-\d{4}-\d{2}\.xlsx$/);
});

test("Super Admin mengimpor barang dari Excel dengan pratinjau", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const code = `IMP-${unique()}`.slice(0, 20).toUpperCase();
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Barang");
  sheet.addRow(["kode", "nama", "kategori", "satuan", "harga", "gudang"]);
  sheet.addRow([code, `Barang impor ${code}`, "Bahan", "kg", 12000, "Pusat, Tostii"]);
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

  await signIn(page, SUPER);
  await page.goto("/super/items/import");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Berkas Excel barang").setInputFiles({
    name: "barang.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
  });
  await expect(page.getByText("Semua baris benar.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Baru", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Simpan impor" }).click();
  await expect(page.getByText("1 barang disimpan.")).toBeVisible();

  await page.goto(`/super/items?q=${code}`);
  await expect(page.getByText(`Barang impor ${code}`).first()).toBeVisible();
});

test("riwayat aktivitas bisa disaring per jenis data", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  const name = `Riwayat ${unique()}`;
  await signIn(page, SUPER);
  await page.goto("/super/items/categories");
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page.getByRole("dialog").getByLabel("Nama kategori").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Simpan kategori" }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();

  await page.goto("/super/audit?table=categories");
  await expect(page.getByText(/Buat Kategori/).first()).toBeVisible();
});

test("halaman alat Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const path of ["/super/audit", "/super/items/import", "/super/accounts"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});
