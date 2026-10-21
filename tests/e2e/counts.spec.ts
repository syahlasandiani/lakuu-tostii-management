import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

// Alur go-live sampai Cek Stok pertama, memakai outlet baru dari global-setup.
test("Super Admin mengatur stok awal outlet baru", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto("/super/stock");
  await expect(page.getByRole("link", { name: "Atur Stok Awal" })).toBeVisible();

  await page.goto(`/super/stock/opening?warehouse=${outlet.id}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 1, name: "Atur Stok Awal" })).toBeVisible();
  await expect(page.getByText(outlet.name).first()).toBeVisible();
  await page.getByLabel("Sisa UHT").fill("5");
  await page.getByLabel("Sisa Gula pasir").fill("3");
  // Belum semua diisi: ditolak dengan nama barangnya.
  await page.getByRole("button", { name: "Simpan stok awal" }).click();
  await expect(page.getByText("Cup 12 belum diisi")).toBeVisible();
  await page.getByRole("button", { name: "Isi 0 untuk yang kosong" }).click();
  await page.getByLabel("Sisa Cup 12").fill("40");
  await page.getByRole("button", { name: "Simpan stok awal" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, simpan" }).click();

  await expect(page).toHaveURL(new RegExp(`/super/stock\\?warehouse=${outlet.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();
});

test("admin outlet mengirim Cek Stok: pemakaian, selisih, lalu terkunci", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, outlet.account);
  await page.goto("/outlet/count");
  await page.waitForLoadState("networkidle");

  // Barang pcs menolak pecahan.
  await page.getByLabel("Cup 12").fill("2,5");
  await expect(page.getByText("isi bilangan bulat")).toBeVisible();
  await page.getByLabel("Cup 12").fill("");

  await page.getByLabel("Gula pasir").fill("1");
  await expect(page.getByText("Pemakaian 2 kg")).toBeVisible();
  await page.getByLabel("UHT").fill("6");
  await page.getByRole("button", { name: "Kirim Cek Stok" }).click();

  const surplus = page.getByRole("alertdialog");
  await expect(surplus.getByText("Selisih terdeteksi")).toBeVisible();
  await expect(surplus).toContainText("UHT");
  await surplus.getByRole("button", { name: "Ya, sudah benar" }).click();

  await expect(page.getByText(/Cek Stok .* terkirim\./)).toBeVisible();
  await expect(page.getByLabel("Gula pasir")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Kirim Cek Stok" })).toHaveCount(0);

  // Tetap terkunci setelah dimuat ulang.
  await page.reload();
  await expect(page.getByText(/Cek Stok .* terkirim\./)).toBeVisible();
  await expect(page.getByLabel("Gula pasir")).toHaveValue("1");
});

test("admin outlet menandai kemarin libur", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, outlet.account);
  await page.goto("/outlet/home");
  await page.getByRole("link", { name: /Cek Stok kemarin belum dikirim/ }).click();
  await expect(page.getByText("Anda mengisi untuk kemarin")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Kemarin libur" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, libur" }).click();
  await expect(page.getByText(/ditandai libur\./)).toBeVisible();
});

test("halaman Cek Stok tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/count");
  await expect(page.getByRole("heading", { name: /Cek Stok/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("halaman stok dan stok awal Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/opening");
  await expect(page.getByRole("heading", { name: /stok awal/i })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.goto("/super/stock");
  await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});
