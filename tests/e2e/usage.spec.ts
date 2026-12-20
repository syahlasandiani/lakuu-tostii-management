import { expect, test } from "@playwright/test";

import { chooseOption, expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test("Super Admin melihat pemakaian (kartu stok) per gudang dan per bulan", async ({ page }) => {
  await signIn(page, SUPER);
  // Pemakaian adalah submenu Stok; alamat lama (tab di halaman Stok) dialihkan ke sana.
  await page.goto("/super/stock?view=usage");
  await expect(page).toHaveURL(/\/super\/stock\/usage/);
  await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();

  // Semua gudang bisa dipilih, termasuk Gudang Pusat.
  const warehouses = page.getByRole("navigation", { name: "Pilih gudang" });
  await expect(warehouses.getByRole("link", { name: /Pusat/ })).toHaveCount(1);
  await warehouses.getByRole("link", { name: /Tostii/ }).click();
  await expect(page).toHaveURL(/\/super\/stock\/usage\?.*warehouse=2/);

  // Stok awal dan akhir bulan bertanggal, supaya tidak tertukar dengan stok awal go-live.
  await expect(page.getByRole("columnheader", { name: /^Stok 1 \w+$/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /^Stok \d+ \w+$/ })).toHaveCount(2);
  // Tanpa nilai rupiah: kolom Pemakaian berisi jumlah barang (keputusan 17 Desember 2026).
  await expect(page.getByRole("columnheader", { name: "Pemakaian", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: /^Nilai persediaan/ })).toHaveCount(0);
  await expectNoHorizontalScroll(page);

  // Satu barang: rincian mutasi dengan stok sesudahnya, lalu kembali ke semua barang.
  await page
    .getByRole("link", { name: /Rincian pemakaian UHT|^UHT/ })
    .first()
    .click();
  await expect(page).toHaveURL(/item=\d+/);
  // Isinya bergantung pada data uji bulan ini: tabel mutasi yang diawali sisa bulan sebelumnya,
  // atau kalimat pengganti bila barang itu tidak keluar-masuk sama sekali.
  await expect(
    page
      .getByText("Sisa dari bulan sebelumnya")
      .or(page.getByText(/^Tidak ada barang masuk atau keluar pada/)),
  ).toBeVisible();
  await chooseOption(page.getByLabel("Pilih barang"), "Semua barang");
  await expect(page).not.toHaveURL(/item=\d/);

  // Bulan sebelumnya tetap di halaman pemakaian dan gudang yang sama.
  await page.getByRole("link", { name: /Bulan sebelumnya/ }).click();
  await expect(page).toHaveURL(/\/super\/stock\/usage\?.*month=/);
  await expect(page).toHaveURL(/warehouse=2/);
  await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();
});
