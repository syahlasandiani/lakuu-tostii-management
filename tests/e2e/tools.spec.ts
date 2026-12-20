import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER, unique } from "./helpers";

// Alat Super Admin di luar transaksi stok harian: ekspor dan riwayat aktivitas.
test.describe.configure({ mode: "serial" });

test("ekspor hanya untuk Super Admin", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  const response = await page.request.get("/api/export?type=purchases");
  expect(response.status()).toBe(403);
});

test("Super Admin mengunduh rekap pembelian bulanan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /^Unduh Excel rekap / }).click();
  expect((await download).suggestedFilename()).toMatch(/^rekap-pembelian-\d{4}-\d{2}\.xlsx$/);
});

test("riwayat aktivitas bisa disaring per jenis data", async ({ page }) => {
  const name = `Riwayat ${unique()}`;
  await signIn(page, SUPER);
  await page.goto("/super/items/categories");
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page.getByRole("dialog").getByLabel("Nama kategori").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Simpan kategori" }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();

  await page.goto("/super/audit?table=categories");
  // Aktivitas tertulis sebagai kalimat biasa, bukan nama tabel.
  await expect(
    page.getByText(`Menambah kategori ${name}`).filter({ visible: true }).first(),
  ).toBeVisible();
  // Saringan bisa dihapus sekaligus.
  await page.getByRole("link", { name: "Hapus filter" }).click();
  await expect(page).toHaveURL(/\/super\/audit$/);

  // Rentang tanggal terbalik ditukar, dan kolomnya menampilkan rentang yang benar-benar dipakai.
  await page.goto("/super/audit?from=2026-12-10&to=2026-12-01");
  await expect(page.getByRole("button", { name: "Dari tanggal: 1 Desember 2026" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sampai tanggal: 10 Desember 2026" }),
  ).toBeVisible();
});

test("halaman alat Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const path of ["/super/audit", "/super/accounts"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});
