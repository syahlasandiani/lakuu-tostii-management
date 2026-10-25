import { expect, test } from "@playwright/test";

import { financeTabs, itemTabs, outletNav, stockTabs, superNav } from "../../src/config/navigation";
import { expectNoHorizontalScroll, freshOutlet, signIn, SUPER } from "./helpers";

// Setiap menu terbuka tanpa galat, punya judul halaman, dan tidak bisa digeser ke samping.
test("semua menu Super Admin terbuka dengan rapi", async ({ page }) => {
  await signIn(page, SUPER);
  for (const item of superNav.flatMap((group) => group.items)) {
    const response = await page.goto(item.href);
    expect(response?.status(), item.href).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 }), item.href).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

// Menu Super Admin sesuai spesifikasi: enam menu, halaman lain lewat tab di dalamnya.
test("menu Super Admin ringkas dan setiap submenu terbuka dengan rapi", async ({
  page,
}, testInfo) => {
  expect(superNav.flatMap((group) => group.items).map((item) => item.title)).toEqual([
    "Dashboard",
    "Stok",
    "Operasional",
    "Karyawan",
    "Barang",
    "Laporan Keuangan",
  ]);
  await signIn(page, SUPER);
  for (const tab of [...stockTabs, ...itemTabs, ...financeTabs]) {
    const response = await page.goto(tab.href);
    expect(response?.status(), tab.href).toBeLessThan(400);
    // Laptop: submenu halaman yang sedang dibuka tersorot di sidebar.
    if (testInfo.project.name !== "hp") {
      const link = page
        .getByRole("navigation", { name: "Menu utama" })
        .getByRole("link", { name: tab.title, exact: true });
      await expect(link, tab.href).toHaveAttribute("aria-current", "page");
    }
    await expect(page.getByRole("heading", { level: 1 }), tab.href).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

test("Laporan Keuangan dibuka di Laba Rugi dan submenu berpindah halaman", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Submenu sidebar hanya tampil di laptop.");
  await signIn(page, SUPER);
  await page.goto("/super/finance");
  await expect(page).toHaveURL(/\/super\/finance\/profit-loss$/);
  await page
    .getByRole("navigation", { name: "Menu utama" })
    .getByRole("link", { name: "Gaji", exact: true })
    .click();
  await expect(page).toHaveURL(/\/super\/finance\/payroll$/);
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
  for (const href of [
    ...superNav.flatMap((group) => group.items.map((item) => item.href)),
    ...[...stockTabs, ...itemTabs, ...financeTabs].map((tab) => tab.href),
  ]) {
    await page.goto(href);
    await expect(page, href).toHaveURL(/\/outlet\/home$/);
  }
});

test("Super Admin di HP membuka semua menu lewat tombol Menu", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "hp", "Tombol Menu hanya ada di HP.");
  await signIn(page, SUPER);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Menu" });
  await expect(sheet.getByRole("link", { name: "Karyawan" })).toBeVisible();
  await sheet.getByRole("link", { name: "Barang" }).click();
  await expect(page).toHaveURL(/\/super\/items$/);
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveClass(/text-primary/);
});
