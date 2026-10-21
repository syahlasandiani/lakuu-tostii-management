import { expect, test } from "@playwright/test";

import { financeTabs, outletNav, superNav } from "../../src/config/navigation";
import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

// Setiap menu terbuka tanpa galat, punya judul halaman, dan tidak bisa digeser ke samping.
test("semua menu Super Admin terbuka dengan rapi", async ({ page }) => {
  await signIn(page, SUPER);
  // Semua menu, ditambah tab di dalam Laporan Keuangan.
  for (const item of [...superNav.flatMap((group) => group.items), ...financeTabs]) {
    const response = await page.goto(item.href);
    expect(response?.status(), item.href).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 }), item.href).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

test("semua menu admin outlet terbuka dengan rapi", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  for (const item of outletNav.flatMap((group) => group.items)) {
    const response = await page.goto(item.href);
    expect(response?.status(), item.href).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 }), item.href).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

test("admin outlet tidak bisa membuka halaman Super Admin mana pun", async ({ page }) => {
  await signIn(page, freshOutlet().account);
  for (const item of superNav.flatMap((group) => group.items)) {
    await page.goto(item.href);
    await expect(page, item.href).toHaveURL(/\/outlet\/home$/);
  }
});

test("tab Laporan Keuangan menandai menu yang sama dan membawa bulan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/profit-loss?month=2026-09");
  const tabs = page.getByRole("navigation", { name: "Laporan Keuangan" });
  await tabs.getByRole("link", { name: "Gaji" }).click();
  await expect(page).toHaveURL(/\/super\/payroll\?month=2026-09$/);
  await expect(page.getByText("Gaji · Semua Outlet · September 2026")).toBeVisible();
});

test("Super Admin di HP membuka semua menu lewat tombol Menu", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "hp", "Tombol Menu hanya ada di HP.");
  await signIn(page, SUPER);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet.getByRole("link", { name: "Riwayat Aktivitas" })).toBeVisible();
  await sheet.getByRole("link", { name: "Laporan Keuangan" }).click();
  await expect(page).toHaveURL(/\/super\/profit-loss$/);
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveClass(/text-primary/);
});
