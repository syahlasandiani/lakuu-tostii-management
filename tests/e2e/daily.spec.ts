import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

// Berjalan setelah counts.spec.ts: outlet uji sudah punya stok awal dan rekap stok hari ini
// (Gula pasir sisa 1 kg, UHT lebih 1 liter).
test.describe.configure({ mode: "serial" });

test("Super Admin melihat status rekap dan mengoreksi rekap stok", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);

  // Dashboard: rekap stok outlet uji sudah dikirim hari ini.
  await page.goto("/super/dashboard");
  const card = page
    .locator("section", { hasText: "Rekap Stok Hari Ini" })
    .locator("li", { hasText: outlet.name })
    .filter({ has: page.getByRole("link", { name: "Lihat rekap stok hari ini" }) });
  await expect(card.getByText(/^Terkirim pukul /)).toHaveCount(1);
  await expect(card.getByText("Belum dikirim")).toHaveCount(0);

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

test("halaman harian Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  for (const path of [
    "/super/dashboard",
    `/super/stock/correction/${outlet.id}`,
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
  // Modul keuangan dan karyawan tidak ada di versi ini.
  await page.goto("/super/finance/audit");
  await expect(page).toHaveURL(/\/super\/audit$/);
  await page.goto("/super/finance/profit-loss");
  await expect(page).toHaveURL(/\/super\/dashboard$/);
  await page.goto("/super/employees");
  await expect(page).toHaveURL(/\/super\/accounts$/);
});
