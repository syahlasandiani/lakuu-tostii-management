import path from "node:path";

import { expect, test } from "@playwright/test";

import {
  dispatchSigned,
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

  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await chooseOption(page.getByLabel("Gudang tujuan baris 1"), "Pusat");
  await page.getByLabel("Jumlah baris 1").fill("50");
  // Tempat beli teks bebas: nama toko baru diterima tanpa daftar pemasok.
  await page.getByLabel("Tempat beli baris 1").fill("Toko Sembako Baru");
  await page.getByRole("button", { name: "Tambah barang" }).click();
  // Baris baru menyalin tempat beli baris sebelumnya.
  await expect(page.getByLabel("Tempat beli baris 2")).toHaveValue("Toko Sembako Baru");
  await chooseItem(page, "Barang baris 2", "UHT");
  await chooseOption(page.getByLabel("Gudang tujuan baris 2"), "Tostii");
  await page.getByLabel("Jumlah baris 2").fill("12");
  await page.getByLabel("Tempat beli baris 2").fill("Eceran");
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

  // Barang untuk Tostii menjadi kiriman yang dimulai Disiapkan; Super Admin mengirimnya dengan tanda
  // tangan (keputusan 18 Desember 2026), lalu admin Tostii memeriksa dan menekan Diterima.
  const delivery = page.getByRole("link", { name: /^Kiriman SJ-.* ke Tostii/ });
  await expect(delivery).toContainText("Disiapkan");
  const href = await delivery.getAttribute("href");
  const purchaseUrl = page.url();
  await page.goto(href!);
  await dispatchSigned(page);
  await expect(page.locator("h1").getByText("Dikirim", { exact: true })).toBeVisible();
  await page.goto(purchaseUrl);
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

  // Ubah pembelian: barang ke Tostii sudah diterima, jadi barang dan jumlahnya terkunci; tempat
  // belinya tetap boleh dibetulkan.
  await page.getByRole("link", { name: "Ubah pembelian" }).click();
  await expect(page.getByLabel("Jumlah baris 2")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Hapus barang baris 2" })).toBeDisabled();
  await expect(page.getByLabel("Tempat beli baris 2")).toBeEnabled();
  // Outlet yang sudah dikirimi tetap tampil di pilihan gudang baris baru, tetapi tidak bisa dipilih.
  await page.getByRole("button", { name: "Tambah barang" }).click();
  await chooseItem(page, "Barang baris 3", "UHT");
  await page.getByLabel("Gudang tujuan baris 3").click();
  await expect(page.getByRole("option", { name: "Tostii · sudah dikirim" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Hapus barang baris 3" }).click();
  // Belum ada yang diubah: tidak ada yang perlu disimpan.
  await expect(page.getByRole("button", { name: "Simpan perubahan" })).toBeDisabled();
  await page.getByLabel("Catatan").fill("Nota dibetulkan");
  await page.getByLabel("Tempat beli baris 2").fill("Toko Lain");
  // Isian yang belum disimpan tidak hilang tanpa peringatan.
  await page.getByRole("link", { name: "Rincian pembelian" }).click();
  const leave = page.getByRole("alertdialog");
  await expect(leave).toContainText("Perubahan pembelian belum disimpan");
  await leave.getByRole("button", { name: "Kembali" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  const confirmEdit = page.getByRole("alertdialog");
  await expect(confirmEdit).toContainText("Sudah dikirim ke Tostii");
  // Tempat beli yang diubah ditulis lama → baru.
  await expect(confirmEdit).toContainText(/Eceran → Toko Lain · .*diubah/);
  await confirmEdit.getByRole("button", { name: "Ya, simpan" }).click();
  await expect(page.getByText("Perubahan tersimpan.")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Nota dibetulkan");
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

test("barang wajib kedaluwarsa tanpa tanggal tidak bisa disimpan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/purchases/new");
  await page.waitForLoadState("networkidle");
  await page.locator("#receipt-files").setInputFiles(fixture);
  await chooseItem(page, "Barang baris 1", "Telur");
  await chooseOption(page.getByLabel("Gudang tujuan baris 1"), "Pusat");
  await page.getByLabel("Jumlah baris 1").fill("30");
  await page.getByRole("button", { name: "Simpan pembelian" }).click();
  // Galat tampil di bawah kolomnya, kolom ditandai, dan fokus pindah ke sana.
  await expect(page.getByRole("main").getByText("Isi tanggal kedaluwarsa.")).toBeVisible();
  const expiry = page.getByLabel("Kedaluwarsa baris 1");
  await expect(expiry).toHaveAttribute("aria-invalid", "true");
  await expect(expiry).toBeFocused();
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
