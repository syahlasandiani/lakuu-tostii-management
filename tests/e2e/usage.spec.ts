import { expect, test } from "@playwright/test";

import { chooseOption, expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test("Super Admin melihat pemakaian (kartu stok) per gudang dan per bulan", async ({
  page,
}, testInfo) => {
  await signIn(page, SUPER);
  // Pemakaian adalah submenu Stok; alamat lama (tab di halaman Stok) dialihkan ke sana.
  await page.goto("/super/stock?view=usage");
  await expect(page).toHaveURL(/\/super\/stock\/usage/);
  await expect(page.getByRole("heading", { level: 1, name: "Pemakaian" })).toBeVisible();

  // Semua gudang bisa dipilih, termasuk Gudang Pusat.
  const warehouses = page.getByRole("navigation", { name: "Pilih gudang" });
  await expect(warehouses.getByRole("link", { name: /Pusat/ })).toHaveCount(1);
  await warehouses.getByRole("link", { name: /Tostii/ }).click();
  await expect(page).toHaveURL(/\/super\/stock\/usage\?.*warehouse=2/);

  // Laptop: tabel ringkasan berkolom. HP: daftar per barang tanpa kepala kolom.
  if (testInfo.project.name === "laptop") {
    await expect(page.getByRole("columnheader", { name: "Stok awal" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Stok akhir" })).toBeVisible();
  }
  await expectNoHorizontalScroll(page);

  // Satu barang: rincian mutasi dengan stok sesudahnya, lalu kembali ke semua barang.
  await page
    .getByRole("link", { name: /Rincian pemakaian UHT|^UHT/ })
    .first()
    .click();
  await expect(page).toHaveURL(/item=\d+/);
  await expect(page.getByText("Stok awal").first()).toBeVisible();
  await chooseOption(page.getByLabel("Pilih barang"), "Semua barang");
  await expect(page).not.toHaveURL(/item=\d/);

  // Bulan sebelumnya tetap di halaman pemakaian dan gudang yang sama.
  await page.getByRole("link", { name: /Bulan sebelumnya/ }).click();
  await expect(page).toHaveURL(/\/super\/stock\/usage\?.*month=/);
  await expect(page).toHaveURL(/warehouse=2/);
  await expect(page.getByRole("heading", { level: 1, name: "Pemakaian" })).toBeVisible();
});

// Tahap 3 #14: pemakaian per minggu (Senin–Minggu) dalam bulan terpilih.
test("Super Admin melihat pemakaian mingguan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/usage?warehouse=2");
  await page
    .getByRole("navigation", { name: "Pilih rentang pemakaian" })
    .getByRole("link", { name: "Mingguan" })
    .click();
  await expect(page).toHaveURL(/view=weekly/);
  // Tabel per minggu, atau keterangan bila bulan ini belum ada pemakaian.
  await expect(
    page
      .getByRole("heading", { name: /^Pemakaian per minggu/ })
      .or(page.getByText(/^Belum ada pemakaian di Tostii/)),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);
  // Pilihan gudang tetap di tampilan mingguan.
  await page
    .getByRole("navigation", { name: "Pilih gudang" })
    .getByRole("link", { name: /Pusat/ })
    .click();
  await expect(page).toHaveURL(/view=weekly/);
});
