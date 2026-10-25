import ExcelJS from "exceljs";
import { expect, test } from "@playwright/test";

import {
  chooseOption,
  expectNoHorizontalScroll,
  freshOutlet,
  signIn,
  SUPER,
  unique,
} from "./helpers";

test.describe.configure({ mode: "serial" });

test("Super Admin mencatat biaya operasional outlet", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto(`/super/expenses?warehouse=${outlet.id}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Catat biaya" }).click();
  const dialog = page.getByRole("dialog");
  await chooseOption(dialog.getByLabel("Kategori"), "Lain-lain");
  await dialog.getByLabel("Nominal").fill("150000");
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(dialog.getByText("Tulis keterangan untuk biaya lain-lain.")).toBeVisible();
  await dialog.getByLabel("Keterangan").fill("Sewa tempat");
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Lain-lain · Sewa tempat")).toBeVisible();
});

test("laba rugi tampil per outlet dan bisa diunduh ke Excel", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto("/super/finance/profit-loss");
  await expect(page.getByRole("columnheader", { name: outlet.name })).toBeVisible();
  await expect(page.getByRole("row", { name: /Laba bersih/ })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Unduh Excel" }).click();
  expect((await download).suggestedFilename()).toMatch(/^laba-rugi-\d{4}-\d{2}\.xlsx$/);
});

test("ekspor hanya untuk Super Admin", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  const response = await page.request.get("/api/export?type=profit-loss");
  expect(response.status()).toBe(403);
});

test("Super Admin membayar dan membatalkan reimburse", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await page.goto("/super/finance/reimbursements");
  await page.waitForLoadState("networkidle");
  const fasya = page.locator("section", { has: page.getByRole("heading", { name: "Fasya" }) });
  const pay = fasya.getByRole("button", { name: "Tandai sudah dibayar" });
  test.skip((await pay.count()) === 0, "Tidak ada pembelian Fasya yang belum dibayar bulan ini.");
  const note = `Transfer ${unique()}`;
  await pay.click();
  await page.getByLabel("Catatan (opsional)").fill(note);
  await page.getByRole("button", { name: "Simpan pembayaran" }).click();
  await expect(fasya.getByText(note)).toBeVisible();

  await fasya.getByRole("button", { name: "Batalkan" }).last().click();
  await page.getByLabel("Alasan").fill("Salah nominal");
  await page.getByRole("button", { name: "Batalkan pembayaran" }).click();
  await expect(fasya.getByText("Dibatalkan").last()).toBeVisible();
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

test("riwayat perubahan bisa disaring", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await page.goto("/super/finance/audit?table=operating_expenses");
  await expect(page.getByText(/Buat Operasional/).first()).toBeVisible();
});

test("halaman keuangan tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const path of [
    "/super/finance/profit-loss",
    "/super/finance/revenue",
    "/super/finance/reimbursements",
    "/super/finance/expenses",
    "/super/finance/payroll",
    "/super/finance/audit",
    "/super/expenses",
    "/super/items/import",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});
