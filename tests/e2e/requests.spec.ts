import { expect, test } from "@playwright/test";

import { chooseItem, expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

const LAKUU = { email: "admin.lakuu@example.com", password: "password123" };

test("admin Lakuu meminta barang, Super Admin menyetujui dengan membuat kiriman", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  const lakuu = await (await browser.newContext()).newPage();
  await signIn(lakuu, LAKUU);
  await lakuu.goto("/outlet/requests/new");
  await lakuu.waitForLoadState("networkidle");
  await chooseItem(lakuu, "Barang baris 1", "Gula pasir");
  await lakuu.getByLabel("Jumlah baris 1").fill("1");
  await lakuu.getByLabel("Catatan untuk Super Admin (opsional)").fill("Uji permintaan");
  await lakuu.getByRole("button", { name: "Kirim permintaan" }).click();
  await lakuu.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
  await expect(lakuu.getByText("Permintaan terkirim ke Super Admin.")).toBeVisible();
  await expect(lakuu.locator("h1").getByText("Menunggu", { exact: true })).toBeVisible();
  const requestId = new URL(lakuu.url()).pathname.split("/").pop();

  await signIn(page, SUPER);
  await page.goto(`/super/stock/requests/${requestId}`);
  await expect(page.getByText("Catatan dari outlet: Uji permintaan")).toBeVisible();
  await page.getByRole("link", { name: "Setujui dan kirim" }).click();
  await expect(page.getByLabel("Outlet tujuan")).toBeDisabled();
  await expect(page.getByLabel("Jumlah baris 1")).toHaveValue("1");
  await page.getByLabel("Dibawa oleh").fill("Fasya");
  await page.getByRole("button", { name: "Setujui dan kirim" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.getByText("Pengiriman tersimpan.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Permintaan PS-/ })).toBeVisible();

  // Outlet melihat permintaannya disetujui, dan aktivitasnya tercatat di riwayat outlet.
  await lakuu.reload();
  await expect(lakuu.locator("h1").getByText("Disetujui", { exact: true })).toBeVisible();
  await expect(lakuu.getByText(/^Dikirim sebagai SJ-/)).toBeVisible();
  await lakuu.goto("/outlet/audit");
  await expect(lakuu.getByText("Menyetujui permintaan stok Lakuu").first()).toBeVisible();
  await expect(
    lakuu.getByText("Meminta barang dari Gudang Pusat untuk Lakuu").first(),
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
