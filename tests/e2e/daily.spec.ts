import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

// Berjalan setelah counts.spec.ts: outlet uji sudah punya stok awal dan rekap stok hari ini
// (Gula pasir sisa 1 kg, UHT lebih 1 liter).
test.describe.configure({ mode: "serial" });

test("admin outlet mengirim laporan pemasukan tunai dan QRIS lalu terkunci", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/revenue");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Tunai").fill("850000");
  await page.getByLabel("QRIS").fill("420000");
  await expect(page.getByText(/Rp1\.270\.000/).first()).toBeVisible();
  await page.getByRole("button", { name: "Kirim laporan" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.getByText("Terkirim.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim laporan" })).toHaveCount(0);
});

test("Super Admin melihat status laporan dan mengoreksi pemasukan serta rekap stok", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);

  // Dashboard: rekap stok dan laporan pemasukan outlet uji sudah dikirim hari ini.
  await page.goto("/super/dashboard");
  const card = page
    .locator("section", { hasText: "Laporan Hari Ini" })
    .locator("li", { hasText: outlet.name })
    .filter({ has: page.getByRole("link", { name: "Lihat rekap stok hari ini" }) });
  await expect(card).toContainText("Rekap Stok");
  // Rekap stok "Terkirim pukul …" dan pemasukan berisi totalnya.
  await expect(card.getByText(/^Terkirim pukul /)).toHaveCount(1);
  await expect(card.getByText("Belum dikirim")).toHaveCount(0);

  // Laporan Keuangan › Pemasukan: koreksi lewat modal, alasan wajib.
  await page.goto("/super/finance/revenue");
  const section = page.locator("section", {
    has: page.getByRole("heading", { name: new RegExp(`^${outlet.name} · total`) }),
  });
  await expect(section).toContainText(/Rp1\.270\.000/);
  await section.getByRole("button", { name: "Koreksi", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("QRIS").fill("430000");
  await expect(dialog.getByRole("button", { name: "Simpan koreksi" })).toBeDisabled();
  await dialog.getByLabel("Alasan").fill("Salah ketik QRIS");
  await dialog.getByRole("button", { name: "Simpan koreksi" }).click();
  await expect(dialog).toBeHidden();
  await expect(section).toContainText(/Rp1\.280\.000/);

  // Koreksi rekap stok dibuka dari kartu Dashboard.
  await page.goto("/super/dashboard");
  await card.getByRole("link", { name: "Lihat rekap stok hari ini" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^${outlet.name} · `) })).toBeVisible();
  await expect(page.getByText("Terkirim", { exact: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Gula pasir").fill("2");
  await page.getByLabel("Alasan koreksi").fill("Salah hitung gula");
  await page.getByRole("button", { name: "Simpan koreksi" }).click();
  await expect(
    page.getByText("Rekap stok dikoreksi dan barang terpakai dihitung ulang."),
  ).toBeVisible();
});

test("halaman laporan pemasukan outlet tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/revenue");
  await expect(page.getByRole("heading", { level: 1, name: /Laporan Pemasukan/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("halaman harian Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  for (const path of [
    "/super/dashboard",
    `/super/stock/correction/${outlet.id}`,
    "/super/finance/revenue",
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
  await expect(page).toHaveURL(new RegExp(`/super/stock/correction/${outlet.id}`));
  await page.goto("/super/purchases");
  await expect(page).toHaveURL(/\/super\/stock\/purchases$/);
  await page.goto("/super/stock/review");
  await expect(page).toHaveURL(/\/super\/dashboard$/);
});
