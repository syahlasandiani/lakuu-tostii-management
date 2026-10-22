import { expect, test, type Page } from "@playwright/test";

import { expectNoHorizontalScroll, signIn, SUPER } from "./helpers";

test.describe.configure({ mode: "serial" });

async function fillShipment(page: Page, outlet: string, quantity: string) {
  await page.goto("/super/shipments/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Outlet tujuan").selectOption({ label: outlet });
  await page
    .getByLabel("Barang baris 1", { exact: true })
    .selectOption({ label: "Gula pasir (kg)" });
  await page.getByLabel("Jumlah baris 1").fill(quantity);
  await page.getByRole("button", { name: "Kirim barang" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
}

test("Super Admin mengirim gula ke Lakuu FIB dan admin Lakuu FIB melihatnya sebagai barang masuk", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await fillShipment(page, "Lakuu FIB", "2");
  await expect(
    page.getByText("Pengiriman tersimpan. Stok sudah berpindah dari Pusat ke Lakuu FIB."),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "2 kg" })).toBeVisible();

  const lakuu = await (await browser.newContext()).newPage();
  await signIn(lakuu, { email: "admin.lakuu@example.com", password: "password123" });
  const incoming = lakuu.locator("section", { hasText: "Barang masuk hari ini" });
  await expect(incoming).toContainText("Gula pasir");
});

test("pengiriman melebihi stok Pusat ditolak dengan pesan yang jelas", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await fillShipment(page, "Tostii Soedarto", "999999");
  await expect(page.getByText(/Stok Pusat tidak cukup\. Gula pasir: kurang/)).toBeVisible();
  await expect(page).toHaveURL(/\/super\/shipments\/new$/);
});

test("Super Admin membatalkan pengiriman dengan alasan", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Cukup diuji sekali di laptop.");
  await signIn(page, SUPER);
  await fillShipment(page, "Tostii Soedarto", "1");
  await expect(page.getByText(/Pengiriman tersimpan/)).toBeVisible();
  await page.getByRole("button", { name: "Batalkan" }).click();
  await page.getByLabel("Alasan pembatalan").fill("Salah outlet tujuan");
  await page.getByRole("button", { name: "Batalkan pengiriman" }).click();
  await expect(page.getByText("Dibatalkan").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Batalkan" })).toBeHidden();
});

test("halaman pengiriman tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const target of ["/super/shipments", "/super/shipments/new"]) {
    await page.goto(target);
    await expectNoHorizontalScroll(page);
  }
});
