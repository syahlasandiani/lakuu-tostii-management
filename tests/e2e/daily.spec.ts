import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

// Berjalan setelah counts.spec.ts: outlet uji sudah punya stok awal dan Cek Stok hari ini
// (Gula pasir sisa 1 kg, UHT lebih 1 liter).
test.describe.configure({ mode: "serial" });

test("admin outlet mengirim pemasukan tunai dan QRIS lalu terkunci", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/revenue");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Tunai").fill("850000");
  await page.getByLabel("QRIS").fill("420000");
  await expect(page.getByText(/Rp\s1\.270\.000/).first()).toBeVisible();
  await page.getByRole("button", { name: "Kirim pemasukan" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.getByText("Terkirim.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim pemasukan" })).toHaveCount(0);
});

test("Super Admin melihat rekap dan mengoreksi pemasukan serta Cek Stok", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);

  await page.goto("/super/dashboard");
  const card = page.getByRole("link", { name: new RegExp(outlet.name) }).first();
  await expect(card).toContainText(/Rp\s1\.270\.000/);

  await page.goto(`/super/revenue?warehouse=${outlet.id}`);
  await expect(page.getByText(`Pemasukan · ${outlet.name}`)).toBeVisible();
  await page.getByRole("link", { name: "Koreksi" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Laporan Harian" })).toBeVisible();
  await expect(page.getByText(new RegExp(`^${outlet.name} · `))).toBeVisible();
  await page.waitForLoadState("networkidle");

  await page.getByLabel("QRIS").fill("430000");
  await page.getByLabel("Alasan koreksi").first().fill("Salah ketik QRIS");
  await page.getByRole("button", { name: "Simpan koreksi pemasukan" }).click();
  await expect(page.getByText("Pemasukan dikoreksi.")).toBeVisible();

  await page.getByLabel("Gula pasir").fill("2");
  await page.getByLabel("Alasan koreksi").last().fill("Salah hitung gula");
  await page.getByRole("button", { name: "Simpan koreksi Cek Stok" }).click();
  await expect(page.getByText("Cek Stok dikoreksi dan pemakaian dihitung ulang.")).toBeVisible();
});

test("Super Admin meninjau penyesuaian kuning", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur isi data cukup diuji sekali di laptop.");
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  await page.goto("/super/stock/review");
  const row = page
    .getByRole("listitem")
    .filter({ hasText: outlet.name })
    .filter({ hasText: "UHT" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Sudah ditinjau" }).click();
  await page.getByLabel("Catatan (opsional)").fill("Sisa dari kiriman kemarin");
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, sudah ditinjau" }).click();
  await expect(row).toHaveCount(0);
});

test("halaman pemasukan outlet tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  await page.goto("/outlet/revenue");
  await expect(page.getByRole("heading", { level: 1, name: /Pemasukan/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("halaman M5 Super Admin tidak bisa digeser ke samping", async ({ page }) => {
  const outlet = freshOutlet();
  await signIn(page, SUPER);
  for (const path of [
    "/super/dashboard",
    `/super/daily?warehouse=${outlet.id}`,
    `/super/revenue?warehouse=${outlet.id}`,
    `/super/stock?warehouse=${outlet.id}&view=compare`,
    "/super/stock/review",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
  await expect(page.getByRole("heading", { name: "Penyesuaian Stok" })).toBeVisible();
});
