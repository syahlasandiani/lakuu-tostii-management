import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

// Lokasi browser palsu: di sekitar titik outlet uji (lihat fresh-outlet.ts).
const NEAR = { latitude: -7.0505, longitude: 110.4402, accuracy: 15 };
const FAR = { latitude: -7.06, longitude: 110.44, accuracy: 15 };

test("karyawan absen dengan tombol, hanya di sekitar outlet, tanpa angka upah", async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(FAR);
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/attendance");
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Absen masuk" }).click();
  await expect(page.getByRole("main").getByText(/Anda sekitar \d+ m dari/)).toBeVisible();

  await context.setGeolocation(NEAR);
  await page.getByRole("button", { name: "Absen masuk" }).click();
  await expect(page.getByText(/Absen masuk tercatat pukul \d\d:\d\d/)).toBeVisible();
  await page.getByRole("button", { name: "Absen pulang" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, pulang" }).click();
  await expect(page.getByText(/Absensi hari ini selesai/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Absen/ })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Rp");
});

test("Super Admin mengoreksi absensi dan gaji ikut dihitung ulang", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto(`/super/finance/payroll?warehouse=${outlet.id}`);
  const row = page.getByRole("row", { name: /Admin E2E/ });
  await expect(row).toBeVisible();

  await row.getByRole("link", { name: /Admin E2E/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Admin E2E/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page
    .getByRole("button", { name: /Ubah absensi/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Jam masuk").fill("13:00");
  await dialog.getByLabel("Jam pulang").fill("21:00");
  await dialog.getByLabel("Alasan").fill("Sesuai jadwal shift");
  await dialog.getByRole("button", { name: "Simpan" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("13:00–21:00 (8 jam)")).toBeVisible();
  await expect(page.getByText(/Rp56\.000/).first()).toBeVisible();
});

test("halaman absensi dan gaji tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/attendance");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("halaman gaji Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/finance/payroll");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: /Admin/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.goto("/super/employees");
  await expect(page.getByRole("heading", { name: "Lokasi outlet untuk absensi" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});
