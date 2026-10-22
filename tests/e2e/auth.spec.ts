import { expect, test } from "@playwright/test";

import {
  expectNoHorizontalScroll,
  freshOutlet,
  login,
  signIn,
  SUPER,
  TOSTII,
  unique,
} from "./helpers";

test("Super Admin masuk ke dashboard dan bisa keluar", async ({ page }) => {
  await signIn(page, SUPER);
  await expect(page).toHaveURL(/\/super\/dashboard$/);
  await expectNoHorizontalScroll(page);

  await page.goto("/super/master/items");
  await expect(page.getByRole("heading", { level: 1, name: "Barang" })).toBeVisible();
});

// Memakai akun outlet uji yang baru tiap jalannya pengujian, supaya percobaan gagal tidak
// menumpuk dan mengunci akun Super Admin (batas 5 kali gagal per 15 menit).
test("kata sandi salah ditolak dengan pesan yang jelas", async ({ page }) => {
  await login(page, { email: freshOutlet().account.email, password: "salah-sekali" });
  await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("login dikunci setelah 5 kali gagal", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  const account = { email: `kunci.${unique()}@example.com`, password: "salah-sekali" };
  for (let attempt = 0; attempt < 5; attempt++) {
    await login(page, account);
    await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
  }
  await login(page, account);
  await expect(page.getByText(/Terlalu banyak percobaan masuk yang gagal/)).toBeVisible();
});

test("admin outlet masuk ke beranda outletnya dan tidak bisa membuka wilayah Super Admin", async ({
  page,
}) => {
  await signIn(page, TOSTII);
  await expect(page).toHaveURL(/\/outlet\/home$/);
  await expect(page.getByRole("link", { name: /Cek Stok/ }).first()).toBeVisible();

  for (const target of ["/super/master/items", "/super/shipments", "/super/purchases"]) {
    await page.goto(target);
    await expect(page).toHaveURL(/\/outlet\/home$/);
  }
});

// Kasus uji wajib 7 (bagian layar): halaman stok admin outlet tidak menampilkan rupiah sama sekali.
test("halaman stok admin outlet tanpa harga dan nilai", async ({ page }) => {
  await signIn(page, TOSTII);
  await page.goto("/outlet/stock");
  await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();
  await expect(page.locator("main").getByText("Tostii Soedarto", { exact: true })).toBeVisible();
  const html = await page.content();
  expect(html).not.toMatch(/Rp\s?\d|Nilai stok|price|pricePerUnit/i);
  await expectNoHorizontalScroll(page);
});
