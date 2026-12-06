import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

// Alur go-live sampai rekap stok pertama, memakai outlet baru dari global-setup.
test("Super Admin mengatur stok awal outlet baru", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto("/super/stock");
  await expect(page.getByRole("link", { name: "Atur stok awal" })).toBeVisible();

  await page.goto(`/super/stock/opening?warehouse=${outlet.id}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { name: `Atur stok awal ${outlet.name}` })).toBeVisible();
  await page.getByLabel("Sisa UHT").fill("5");
  await page.getByLabel("Sisa Gula pasir").fill("3");
  // Isian yang tidak bisa dibaca ditolak dengan nama barangnya, dan pesannya terlihat.
  await page.getByLabel("Sisa Cup 12").fill("1/2");
  await page.getByRole("button", { name: "Simpan stok awal" }).click();
  await expect(page.getByText(/^Cup 12: /).first()).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();

  // Meninggalkan halaman dengan isian belum disimpan memunculkan peringatan.
  await page.getByRole("link", { name: "Stok", exact: true }).first().click();
  const leave = page.getByRole("alertdialog");
  await expect(leave).toContainText("belum disimpan");
  await leave.getByRole("button", { name: "Batal" }).click();

  // Kolom kosong dihitung 0, jadi cukup perbaiki isian yang salah.
  await page.getByLabel("Sisa Cup 12").fill("40");
  await page.getByRole("button", { name: "Simpan stok awal" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("3 barang diisi");
  await confirm.getByRole("button", { name: "Ya, simpan" }).click();

  await expect(page).toHaveURL(new RegExp(`/super/stock\\?warehouse=${outlet.id}$`));
  await expect(page.getByRole("heading", { name: "Stok", exact: true })).toBeVisible();
});

test("admin outlet mengirim rekap stok: terpakai, selisih, lalu terkunci", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, outlet.account);
  await page.goto("/outlet/counts");
  await page.waitForLoadState("networkidle");

  // Barang pcs menolak pecahan.
  await page.getByLabel("Cup 12").fill("2,5");
  await expect(
    page.getByText("Barang bersatuan pcs harus bilangan bulat, misalnya 1500."),
  ).toBeVisible();
  await page.getByLabel("Cup 12").fill("");

  await page.getByLabel("Gula pasir").fill("1");
  await expect(page.getByText("Terpakai 2 kg")).toBeVisible();
  await page.getByLabel("UHT").fill("6");
  await page.getByRole("button", { name: "Kirim laporan" }).click();

  const surplus = page.getByRole("alertdialog");
  await expect(surplus.getByText("Selisih terdeteksi")).toBeVisible();
  await expect(surplus).toContainText("UHT");
  await surplus.getByRole("button", { name: "Ya, sudah benar" }).click();

  await expect(page.getByText(/Rekap stok .* terkirim\./)).toBeVisible();
  await expect(page.getByLabel("Gula pasir")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Kirim laporan" })).toHaveCount(0);

  // Tetap terkunci setelah dimuat ulang.
  await page.reload();
  await expect(page.getByText(/Rekap stok .* terkirim\./)).toBeVisible();
  await expect(page.getByLabel("Gula pasir")).toHaveValue("1");
});

test("admin outlet menandai kemarin libur", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, outlet.account);
  await page.goto("/outlet/dashboard");
  await page.getByText("kemarin belum dikirim").getByRole("link", { name: "Rekap Stok" }).click();
  await expect(page.getByText("Rekap kemarin, dicatat terlambat.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Kemarin libur" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, libur" }).click();
  await expect(page.getByText(/ditandai libur\./)).toBeVisible();
});

test("halaman rekap stok tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/counts");
  await expect(page.getByRole("heading", { name: /Rekap Stok/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("halaman stok dan stok awal Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/opening");
  await expect(page.getByRole("heading", { name: /stok awal/i })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.goto("/super/stock");
  await expect(page.getByRole("heading", { name: "Stok", exact: true })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

// Tahap 3 #13: tampilan barang tidak bergerak di halaman Stok.
test("Super Admin melihat barang tidak bergerak per lokasi", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock");
  await page.getByRole("link", { name: "Tidak bergerak" }).click();
  await expect(page).toHaveURL(/view=idle/);
  await expect(page.getByRole("heading", { name: "Tidak bergerak" })).toBeVisible();
  const summary = page.getByRole("region", { name: /Barang tidak bergerak di/ });
  await expect(summary.getByText(/^Mati: lebih dari 6 bulan/)).toBeVisible();
  await expectNoHorizontalScroll(page);
});
