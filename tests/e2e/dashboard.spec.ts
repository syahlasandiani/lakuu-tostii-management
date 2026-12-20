import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

// Dashboard sebagai kesimpulan (arahan dosen 17 Desember 2026).
test("Dashboard Super Admin: kiriman, stok habis per outlet, dan pilihan lokasi", async ({
  page,
}) => {
  await signIn(page, SUPER);
  await page.goto("/super/dashboard");
  const summary = page.getByRole("region", { name: "Perlu perhatian" });
  await expect(summary.getByRole("link", { name: /Kiriman/ })).toBeVisible();
  await expect(summary.getByRole("link", { name: /^Tostii/ })).toContainText("barang habis");
  await expect(page.getByRole("heading", { name: "Segera habis" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jumlah stok" })).toBeVisible();
  // Pusat (pilihan bawaan) mengirim barang, outlet memakainya.
  await expect(page.getByRole("heading", { name: "Paling sering dikirim" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paling jarang dikirim" })).toBeVisible();

  // Pilihan lokasi mengganti isi tabel dan daftar paling sering dan paling jarang.
  await page
    .getByRole("navigation", { name: "Pilih lokasi" })
    .getByRole("link", { name: /^Tostii/ })
    .click();
  await expect(page).toHaveURL(/\/super\/dashboard\?warehouse=\d+$/);
  await expect(
    page.getByRole("navigation", { name: "Pilih lokasi" }).getByRole("link", { name: /^Tostii/ }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Paling sering dipakai" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});
