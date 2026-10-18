import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, login, signIn, SUPER, TOSTII } from "./helpers";

test("Super Admin masuk ke dashboard dan bisa keluar", async ({ page }) => {
  await signIn(page, SUPER);
  await expect(page).toHaveURL(/\/super\/dashboard$/);
  await expectNoHorizontalScroll(page);

  await page.goto("/super/master/items");
  await expect(page.getByRole("heading", { name: "Master barang" })).toBeVisible();
});

test("kata sandi salah ditolak dengan pesan yang jelas", async ({ page }) => {
  await login(page, { email: SUPER.email, password: "salah-sekali" });
  await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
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
  await expect(page.getByRole("heading", { name: "Stok Tostii" })).toBeVisible();
  const html = await page.content();
  expect(html).not.toMatch(/Rp\s?\d|Nilai stok|price|pricePerUnit/i);
  await expectNoHorizontalScroll(page);
});
