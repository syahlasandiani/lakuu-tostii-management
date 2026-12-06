import { expect, test } from "@playwright/test";

import { outletNav, sectionTabs, superNav } from "../../src/config/navigation";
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

// Susunan menu 6 Desember 2026: menu rata tanpa submenu; halaman satu alur menjadi tab di dalam
// menunya, dan menu itu tetap tersorot di setiap tabnya.
const superSections = [
  { menu: "Stok", tabs: sectionTabs.stock },
  { menu: "Rekap Stok", tabs: sectionTabs.recap },
  { menu: "Pengiriman", tabs: sectionTabs.shipping },
  { menu: "Data Master", tabs: sectionTabs.master },
];

test("menu Super Admin ringkas dan setiap tab terbuka dengan rapi", async ({ page }) => {
  expect(superNav.flatMap((group) => group.items).map((item) => item.title)).toEqual([
    "Dashboard",
    "Stok",
    "Rekap Stok",
    "Pengiriman",
    "Pembelian",
    "Data Master",
    "Riwayat Aktivitas",
  ]);
  await signIn(page, SUPER);
  for (const { menu, tabs } of superSections) {
    for (const tab of tabs) {
      const response = await page.goto(tab.href);
      expect(response?.status(), tab.href).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 }), tab.href).toHaveText(menu);
      // Tab halaman yang sedang dibuka tersorot.
      await expect(
        page
          .getByRole("navigation", { name: "Halaman di menu ini" })
          .getByRole("link", { name: tab.title, exact: true }),
        tab.href,
      ).toHaveAttribute("aria-current", "page");
      // Menunya tersorot di sidebar.
      await expect(
        page
          .getByRole("navigation", { name: "Menu utama" })
          .getByRole("link", { name: menu, exact: true }),
        tab.href,
      ).toHaveAttribute("aria-current", "page");
      await expectNoHorizontalScroll(page);
    }
  }
});

test("sidebar bisa dikecilkan sampai hanya ikon dan diingat setelah dimuat ulang", async ({
  page,
}) => {
  await signIn(page, SUPER);
  const sidebar = page.locator("#app-sidebar");
  const nav = sidebar.getByRole("navigation", { name: "Menu utama" });
  const wide = (await sidebar.boundingBox())!.width;

  await page.getByRole("button", { name: "Kecilkan menu" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed");
  await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeLessThan(wide / 2);
  // Nama menu disembunyikan dari tampilan, tetapi tautan tetap bernama untuk pembaca layar.
  await expect(nav.getByText("Riwayat Aktivitas")).toHaveClass(/sr-only|collapsed/);
  await nav.getByRole("link", { name: "Riwayat Aktivitas" }).click();
  await expect(page).toHaveURL(/\/super\/audit$/);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed");
  await page.getByRole("button", { name: "Lebarkan menu" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-sidebar", "collapsed");
  await expect(nav.getByText("Riwayat Aktivitas")).toBeVisible();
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
    ...[
      ...sectionTabs.stock,
      ...sectionTabs.recap,
      ...sectionTabs.shipping,
      ...sectionTabs.master,
    ].map((tab) => tab.href),
  ]) {
    await page.goto(href);
    await expect(page, href).toHaveURL(/\/outlet\/dashboard$/);
  }
});
