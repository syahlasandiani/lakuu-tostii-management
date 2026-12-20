import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER, TOSTII } from "./helpers";

// Berjalan setelah counts.spec.ts: outlet uji sudah punya stok awal dan rekap stok hari ini
// (Gula pasir sisa 1 kg, UHT lebih 1 liter).
test.describe.configure({ mode: "serial" });

test("Super Admin mengoreksi rekap stok", async ({ page }) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);

  // Rekap stok outlet uji hari ini sudah dikirim (counts.spec).
  await page.goto(`/super/stock/counts/${outlet.id}`);
  await expect(
    page.getByRole("heading", { name: new RegExp(`^Rekap ${outlet.name} · `) }),
  ).toBeVisible();
  // Status laporan berupa pil di kepala daftar: "Terkirim · 09.23".
  await expect(page.getByText(/^Terkirim · \d{2}\.\d{2}$/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  // Kepala kartu: jumlah barang yang diisi dan yang perlu dicek (UHT lebih dari catatan).
  await expect(page.locator("li", { hasText: "perlu dicek" })).toContainText("1");
  // Bawaannya hanya barang yang diisi outlet; yang kosong muncul lewat "Tampilkan semua barang".
  await expect(page.getByLabel("Cup 12")).toHaveCount(0);
  await page.getByRole("switch", { name: "Tampilkan semua barang" }).click();
  await expect(page.getByLabel("Cup 12")).toHaveAttribute("placeholder", "Ikut catatan");
  await page.getByLabel("Gula pasir").fill("2");
  // Baris yang diubah menyebut angka kiriman karyawan.
  await expect(page.getByText("semula 1 kg", { exact: true })).toBeVisible();
  // Perubahan ditinjau dulu di jendela, sekaligus menulis alasannya.
  await page.getByRole("button", { name: "Tinjau koreksi" }).click();
  const review = page.getByRole("dialog", { name: "Simpan koreksi?" });
  await expect(review.getByText("Gula pasir")).toBeVisible();
  // Tombol simpan tidak mati diam-diam: alasan kosong ditandai di kolomnya.
  await review.getByRole("button", { name: "Simpan koreksi" }).click();
  await expect(review.getByText("Tulis alasan koreksi.", { exact: true })).toBeVisible();
  await expect(review.getByLabel("Alasan koreksi")).toBeFocused();
  await review.getByLabel("Alasan koreksi").fill("Salah hitung gula");
  await review.getByRole("button", { name: "Simpan koreksi" }).click();
  await expect(
    page.getByText("Rekap stok dikoreksi dan barang terpakai dihitung ulang."),
  ).toBeVisible();
});

test("Rekap Outlet dibuka pada laporan terakhir dan tanggal bisa dipilih dari kalender", async ({
  page,
}) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  // Tanpa tanggal di alamat: laporan terakhir yang sudah dikirim (rekap hari ini dari counts.spec).
  await page.goto(`/super/stock/counts/${outlet.id}`);
  await expect(page.getByText(/^Terkirim · \d{2}\.\d{2}$/)).toBeVisible();

  // Tanggal di tengah pemilih hari membuka kalender; memilih tanggal berpindah ke tanggal itu.
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("button", { name: /^Pilih tanggal \(/ })).toBeVisible();
  await page.locator('input[type="date"]').fill("2026-11-02", { force: true });
  await expect(page).toHaveURL(new RegExp(`/super/stock/counts/${outlet.id}\\?date=2026-11-02$`));
});

test("halaman harian Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  for (const path of [
    "/super/dashboard",
    `/super/stock/counts/${outlet.id}`,
    `/super/stock?warehouse=${outlet.id}&view=compare`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

test("alamat lama dialihkan ke susunan menu baru", async ({ page }) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto(`/super/daily?warehouse=${outlet.id}`);
  await expect(page).toHaveURL(new RegExp(`/super/stock/counts/${outlet.id}`));
  await page.goto("/super/purchases");
  await expect(page).toHaveURL(/\/super\/stock\/purchases$/);
  await page.goto("/super/stock/review");
  await expect(page).toHaveURL(/\/super\/dashboard$/);
  // Nama route lama sebelum disamakan antarperan.
  await page.goto(`/super/stock/correction/${outlet.id}?date=2026-11-01`);
  await expect(page).toHaveURL(new RegExp(`/super/stock/counts/${outlet.id}\\?date=2026-11-01$`));
});

test("alamat lama admin outlet dialihkan ke nama route baru", async ({ page }) => {
  await signIn(page, TOSTII);
  await page.goto("/outlet/home");
  await expect(page).toHaveURL(/\/outlet\/dashboard$/);
  await page.goto("/outlet/count");
  await expect(page).toHaveURL(/\/outlet\/counts$/);
});
