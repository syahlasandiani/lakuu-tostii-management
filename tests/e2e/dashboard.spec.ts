import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

// Dashboard sebagai kesimpulan (arahan dosen 17 Desember 2026).
test("Dashboard Super Admin: kiriman, stok habis per outlet, dan pilihan lokasi", async ({
  page,
}) => {
  await signIn(page, SUPER);
  await page.goto("/super/dashboard");
  const summary = page.getByRole("region", { name: "Ringkasan" });
  await expect(summary.getByRole("link", { name: /Kiriman/ })).toBeVisible();
  await expect(summary.getByRole("link", { name: /^Tostii/ })).toContainText("barang habis");
  await expect(page.getByRole("heading", { name: "Segera habis" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pergerakan bulan ini" })).toBeVisible();

  // Pilihan lokasi mengganti isi tabel dan kartu pergerakan.
  await page
    .getByRole("navigation", { name: "Pilih lokasi" })
    .getByRole("link", { name: /^Tostii/ })
    .click();
  await expect(page).toHaveURL(/\/super\/dashboard\?warehouse=\d+$/);
  await expect(
    page.getByRole("navigation", { name: "Pilih lokasi" }).getByRole("link", { name: /^Tostii/ }),
  ).toHaveAttribute("aria-current", "page");
  await expectNoHorizontalScroll(page);
});
