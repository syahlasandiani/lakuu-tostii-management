import { expect, test, type Page } from "@playwright/test";

import { chooseItem, chooseOption, expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

async function fillShipment(page: Page, outlet: string, quantity: string) {
  await page.goto("/super/stock/shipments/new");
  await page.waitForLoadState("networkidle");
  await chooseOption(page.getByLabel("Outlet tujuan"), outlet);
  await page.getByLabel("Dibawa oleh").fill("Fasya");
  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await page.getByLabel("Jumlah baris 1").fill(quantity);
  await page.getByRole("button", { name: "Kirim barang" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
}

test("Super Admin mengirim gula ke Lakuu, admin Lakuu memeriksa lalu menekan Diterima", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await fillShipment(page, "Lakuu", "2");
  await expect(page.getByText("Pengiriman tersimpan.")).toBeVisible();
  // Kiriman dimulai Disiapkan; Super Admin menekan Kirim saat barang berangkat.
  await expect(page.locator("h1").getByText("Disiapkan", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Kirim sekarang" }).click();
  await expect(page.locator("h1").getByText("Dikirim", { exact: true })).toBeVisible();
  const shipmentPath = new URL(page.url()).pathname;
  const shipmentId = shipmentPath.split("/").pop();

  const lakuu = await (await browser.newContext()).newPage();
  await signIn(lakuu, { email: "admin.lakuu@example.com", password: "password123" });
  // Kartu Penerimaan Barang di dashboard outlet menunggu diperiksa.
  await expect(lakuu.getByRole("link", { name: "Periksa Penerimaan Barang" })).toBeVisible();
  await expect(lakuu.getByText(/\d+ kiriman menunggu/)).toBeVisible();
  await lakuu.goto(`/outlet/shipments/${shipmentId}`);
  await expect(lakuu.getByText("Dikirim 2 kg")).toBeVisible();
  await expect(lakuu.getByLabel("Jumlah Gula pasir yang diterima")).toHaveValue("2");
  await lakuu.getByRole("button", { name: "Diterima" }).click();
  await expect(lakuu).toHaveURL(/\/outlet\/shipments$/);

  // Kiriman yang sudah diterima terkunci: tombol Ubah dan Batalkan hilang.
  await page.reload();
  await expect(page.locator("h1").getByText("Diterima", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ubah" })).toHaveCount(0);

  // Tahap 3 #12: rata-rata waktu pengiriman Lakuu bulan ini muncul di atas daftar.
  await page.goto("/super/stock/shipments");
  const times = page.getByRole("region", { name: /Rata-rata waktu pengiriman/ });
  await expect(times.getByText("Lakuu: dikirim → diterima")).toBeVisible();
  await expect(times.getByText(/^Rata-rata \d+ kiriman$/).first()).toBeVisible();
});

test("pengiriman melebihi stok Pusat ditolak dengan pesan yang jelas", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await fillShipment(page, "Tostii", "999999");
  await expect(
    page.locator("main").getByText(/Stok Pusat tidak cukup untuk Gula pasir\. Tersedia/),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/super\/stock\/shipments\/new$/);
});

test("Super Admin membatalkan pengiriman dengan alasan", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await fillShipment(page, "Tostii", "1");
  await expect(page.getByText(/Pengiriman tersimpan/)).toBeVisible();
  await page.getByRole("button", { name: "Batalkan" }).click();
  await page.getByLabel("Alasan pembatalan").fill("Salah outlet tujuan");
  await page.getByRole("button", { name: "Batalkan pengiriman" }).click();
  // Kiriman yang dibatalkan tidak dihapus (Tahap 1 #4): tetap di rinciannya dengan status dan alasan.
  await expect(page).toHaveURL(/\/super\/stock\/shipments\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dibatalkan");
  await expect(page.getByText("Alasan: Salah outlet tujuan")).toBeVisible();
});

test("halaman pengiriman tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const target of ["/super/stock/shipments", "/super/stock/shipments/new"]) {
    await page.goto(target);
    await expectNoHorizontalScroll(page);
  }
});
