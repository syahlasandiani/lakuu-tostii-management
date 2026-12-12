import { expect, test } from "@playwright/test";

import { chooseItem, expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

const LAKUU = { email: "admin.lakuu@example.com", password: "password123" };

test("admin Lakuu meminta barang, Super Admin menyetujui dengan membuat kiriman", async ({
  browser,
  page,
}) => {
  const lakuu = await (await browser.newContext()).newPage();
  await signIn(lakuu, LAKUU);
  await lakuu.goto("/outlet/requests/new");
  await lakuu.waitForLoadState("networkidle");
  await chooseItem(lakuu, "Barang baris 1", "Gula pasir");
  await lakuu.getByLabel("Jumlah baris 1").fill("1");
  await lakuu.getByLabel("Catatan", { exact: true }).fill("Uji permintaan");
  await lakuu.getByRole("button", { name: "Kirim permintaan" }).click();
  await lakuu.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
  await expect(lakuu.getByText("Permintaan terkirim ke Super Admin.")).toBeVisible();
  await expect(lakuu.locator("h1").getByText("Diminta", { exact: true })).toBeVisible();
  const requestId = new URL(lakuu.url()).pathname.split("/").pop();

  await signIn(page, SUPER);
  await page.goto(`/super/stock/requests/${requestId}`);
  await expect(page.getByText("Catatan: Uji permintaan")).toBeVisible();
  await page.getByRole("link", { name: "Setujui dan siapkan" }).click();
  await expect(page.getByLabel("Outlet tujuan")).toBeDisabled();
  await expect(page.getByLabel("Jumlah baris 1")).toHaveValue("1");
  await page.getByLabel("Pengantar").fill("Fasya");
  await page.getByRole("button", { name: "Setujui dan siapkan" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, siapkan" }).click();
  await expect(page.getByText("Pengiriman tersimpan.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Permintaan PS-/ })).toBeVisible();

  // Outlet melihat permintaannya disetujui, dan aktivitasnya tercatat di riwayat outlet.
  await lakuu.reload();
  await expect(lakuu.locator("h1").getByText("Disetujui", { exact: true })).toBeVisible();
  await expect(lakuu.getByText(/^Dikirim sebagai SJ-/)).toBeVisible();
  await lakuu.goto("/outlet/audit");
  // Riwayat berbentuk tabel; yang dicek hanya yang terlihat.
  await expect(
    lakuu.getByText("Menyetujui permintaan stok Lakuu").filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(
    lakuu
      .getByText("Meminta barang dari Gudang Pusat untuk Lakuu")
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
});

test("menu permintaan dan riwayat outlet muat di layar tanpa geser ke samping", async ({
  page,
}) => {
  await signIn(page, LAKUU);
  for (const path of ["/outlet/requests", "/outlet/requests/new", "/outlet/audit"]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});

// Perbaikan halaman admin outlet (6 Desember 2026).
test("form permintaan berkepala dokumen dan barang terbuang ada di tab Rekap Stok", async ({
  page,
}) => {
  await signIn(page, LAKUU);
  await page.goto("/outlet/requests/new");
  await expect(page.getByLabel("Outlet", { exact: true })).toHaveValue("Lakuu");
  await expect(page.getByLabel("Diminta oleh")).not.toHaveValue("");
  await expect(page.getByLabel("Tanggal permintaan")).toHaveAttribute("readonly", "");

  // Alamat lama menu Waste diarahkan ke tab Barang Terbuang di Rekap Stok.
  await page.goto("/outlet/waste");
  await expect(page).toHaveURL(/\/outlet\/counts\/waste$/);
  const tabs = page.getByRole("navigation", { name: "Halaman di menu ini" });
  await expect(tabs.getByRole("link", { name: "Barang Terbuang" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText("Catat barang terbuang").first()).toBeVisible();
  await expectNoHorizontalScroll(page);
});
