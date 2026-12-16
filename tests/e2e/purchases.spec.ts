import path from "node:path";

import { expect, test } from "@playwright/test";

import {
  signReceipt,
  chooseItem,
  chooseOption,
  expectNoHorizontalScroll,
  signIn,
  SUPER,
  TOSTII,
} from "./helpers";

const fixture = path.join(__dirname, "fixtures", "nota.png");

test.describe.configure({ mode: "serial" });

// Kasus uji wajib 8 lewat layar: satu nota berisi barang untuk Pusat dan Tostii.
test("Super Admin mencatat pembelian untuk dua gudang dengan foto nota", async ({
  browser,
  page,
}) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  // Form harus sudah aktif di browser sebelum file dipilih.
  await page.waitForLoadState("networkidle");

  await page.locator("#receipt-files").setInputFiles(fixture);
  await page.getByLabel("Nominal nota 1").fill("1.250.000");

  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await chooseOption(page.getByLabel("Gudang tujuan baris 1"), "Pusat");
  await page.getByLabel("Jumlah baris 1").fill("50");
  // Tempat beli teks bebas: nama toko baru diterima tanpa daftar pemasok.
  await page.getByLabel("Tempat beli baris 1").fill("Toko Sembako Baru");
  await page.getByLabel("Harga total baris 1").fill("1046000");
  await expect(page.getByText("Rp20.920 / kg", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tambah barang" }).click();
  // Baris baru menyalin tempat beli baris sebelumnya.
  await expect(page.getByLabel("Tempat beli baris 2")).toHaveValue("Toko Sembako Baru");
  await chooseItem(page, "Barang baris 2", "UHT");
  await chooseOption(page.getByLabel("Gudang tujuan baris 2"), "Tostii");
  await page.getByLabel("Jumlah baris 2").fill("12");
  await page.getByLabel("Tempat beli baris 2").fill("Eceran");
  await page.getByLabel("Harga total baris 2").fill("204000");
  // UHT (Bahan Olahan) wajib bertanggal kedaluwarsa; gula tidak (keputusan 6 Desember 2026).
  await expect(page.getByText("Kedaluwarsa (wajib)")).toBeVisible();
  await expect(page.getByText("Kedaluwarsa (opsional)")).toBeVisible();
  await page.getByLabel("Kedaluwarsa baris 2").fill("2099-12-31");

  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Masuk ke Pusat");
  await expect(confirm).toContainText("Masuk ke Tostii");
  await confirm.getByRole("button", { name: "Ya, simpan" }).click();

  await expect(page.getByText("Pembelian tersimpan.")).toBeVisible();
  await expect(page.getByText("Rp1.250.000").first()).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Toko Sembako Baru");
  await expect(page.getByRole("main")).toContainText("Eceran");
  await expect(page.getByRole("main")).toContainText("Kedaluwarsa 31 Desember 2099");
  // Foto nota bisa dibuka Super Admin.
  const image = page.getByRole("img", { name: /Nota/ });
  await expect(image).toBeVisible();
  const src = await image.getAttribute("src");
  const response = await page.request.get(src!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\//);

  // Barang untuk Tostii menjadi kiriman yang langsung dikirim; admin Tostii memeriksa lalu menekan Diterima.
  const delivery = page.getByRole("link", { name: /^Kiriman SJ-.* ke Tostii/ });
  await expect(delivery).toContainText("Dikirim");
  const href = await delivery.getAttribute("href");
  const tostii = await (await browser.newContext()).newPage();
  await signIn(tostii, { email: "admin.tostii@example.com", password: "password123" });
  await tostii.goto(`/outlet/shipments/${href!.split("/").pop()}`);
  await expect(tostii.getByText("Dari pembelian", { exact: false })).toBeVisible();
  await signReceipt(tostii);
  await tostii.getByRole("button", { name: "Diterima" }).click();
  await tostii.getByRole("button", { name: "Ya, terima" }).click();
  // Penerimaan selesai: arsip tanda tangan tampil di rincian kiriman yang sama.
  await expect(tostii.getByRole("img", { name: "Tanda tangan Budi" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: /^Kiriman SJ-.* ke Tostii/ })).toContainText(
    "Diterima",
  );

  // Ubah pembelian: barang ke Tostii sudah diterima, jadi barang dan jumlahnya terkunci; harganya
  // tetap boleh dibetulkan.
  await page.getByRole("link", { name: "Ubah pembelian" }).click();
  await expect(page.getByLabel("Jumlah baris 2")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Hapus barang baris 2" })).toBeDisabled();
  await expect(page.getByLabel("Harga total baris 2")).toBeEnabled();
  // Outlet yang sudah menerima tetap tampil di pilihan gudang baris baru, tetapi tidak bisa dipilih.
  await page.getByRole("button", { name: "Tambah barang" }).click();
  await chooseItem(page, "Barang baris 3", "UHT");
  await page.getByLabel("Gudang tujuan baris 3").click();
  await expect(page.getByRole("option", { name: "Tostii · sudah diterima" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Hapus barang baris 3" }).click();
  // Belum ada yang diubah: tidak ada yang perlu disimpan.
  await expect(page.getByRole("button", { name: "Simpan perubahan" })).toBeDisabled();
  await page.getByLabel("Catatan").fill("Nota dibetulkan");
  await page.getByLabel("Harga total baris 2").fill("26000");
  // Isian yang belum disimpan tidak hilang tanpa peringatan.
  await page.getByRole("link", { name: "Rincian pembelian" }).click();
  const leave = page.getByRole("alertdialog");
  await expect(leave).toContainText("Perubahan pembelian belum disimpan");
  await leave.getByRole("button", { name: "Kembali" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  const confirmEdit = page.getByRole("alertdialog");
  await expect(confirmEdit).toContainText("Sudah diterima Tostii");
  // Harga yang diubah ditulis lama → baru.
  await expect(confirmEdit).toContainText(/Rp[\d.]+ → Rp26\.000 · .* · diubah/);
  await confirmEdit.getByRole("button", { name: "Ya, simpan" }).click();
  await expect(page.getByText("Perubahan tersimpan.")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Nota dibetulkan");
});

// Tahap 2 #8: berjalan sesudah tes di atas, jadi Gula pasir sudah punya pembelian sebagai pembanding.
test("harga yang naik lebih dari 20% diperingatkan sebelum dan sesudah disimpan", async ({
  page,
}) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  await page.waitForLoadState("networkidle");
  await page.locator("#receipt-files").setInputFiles(fixture);
  await page.getByLabel("Nominal nota 1").fill("2.500.000");
  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await chooseOption(page.getByLabel("Gudang tujuan baris 1"), "Pusat");
  await page.getByLabel("Jumlah baris 1").fill("50");
  await page.getByLabel("Harga total baris 1").fill("2500000");
  await expect(page.getByText(/Naik \d+% dari rata-rata 90 hari/)).toBeVisible();

  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Harga naik lebih dari 20% dari rata-rata 90 hari");
  await confirm.getByRole("button", { name: "Ya, simpan" }).click();
  await expect(page.getByText("Pembelian tersimpan.")).toBeVisible();
  await expect(
    page
      .getByRole("main")
      .getByText(/^Naik \d+%$/)
      .first(),
  ).toBeVisible();
});

test("pembelian tanpa foto nota tidak bisa disimpan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  await chooseItem(page, "Barang baris 1", "Telur");
  await chooseOption(page.getByLabel("Gudang tujuan baris 1"), "Pusat");
  await page.getByLabel("Jumlah baris 1").fill("30");
  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  await expect(page.getByRole("main").getByText("Tambahkan minimal satu foto nota.")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});

test("pembelian tanpa harga barang tidak bisa disimpan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  await page.waitForLoadState("networkidle");
  await page.locator("#receipt-files").setInputFiles(fixture);
  await page.getByLabel("Nominal nota 1").fill("60.000");
  await chooseItem(page, "Barang baris 1", "Telur");
  await chooseOption(page.getByLabel("Gudang tujuan baris 1"), "Pusat");
  await page.getByLabel("Jumlah baris 1").fill("30");
  await page.getByLabel("Kedaluwarsa baris 1").fill("2099-12-31");
  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  // Galat tampil di bawah kolomnya, kolom ditandai, dan fokus pindah ke sana.
  await expect(page.getByRole("main").getByText("Isi harga total sesuai nota.")).toBeVisible();
  const price = page.getByLabel("Harga total baris 1");
  await expect(price).toHaveAttribute("aria-invalid", "true");
  await expect(price).toBeFocused();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});

test("admin outlet tidak bisa membuka pembelian maupun foto nota", async ({ page }) => {
  await signIn(page, TOSTII);
  await page.goto("/super/stock/purchases");
  await expect(page).toHaveURL(/\/outlet\/dashboard$/);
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
