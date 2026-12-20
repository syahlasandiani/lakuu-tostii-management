import { expect, test, type Page } from "@playwright/test";

import {
  dispatchSigned,
  chooseItem,
  chooseOption,
  expectNoHorizontalScroll,
  signIn,
  signReceipt,
  SUPER,
} from "./helpers";

test.describe.configure({ mode: "serial" });

async function fillShipment(page: Page, outlet: string, quantity: string) {
  await page.goto("/super/stock/shipments/new");
  await page.waitForLoadState("networkidle");
  await chooseOption(page.getByLabel("Outlet tujuan"), outlet);
  await page.getByLabel("Pengantar").fill("Fasya");
  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await page.getByLabel("Jumlah baris 1").fill(quantity);
  await page.getByRole("button", { name: "Siapkan kiriman" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, siapkan" }).click();
}

test("Super Admin mengirim gula ke Lakuu, admin Lakuu memeriksa lalu menekan Diterima", async ({
  browser,
  page,
}) => {
  await signIn(page, SUPER);
  await fillShipment(page, "Lakuu", "2");
  await expect(page.getByText("Kiriman disiapkan.")).toBeVisible();
  // Kiriman dimulai Disiapkan; Super Admin menekan Kirim saat barang berangkat.
  await expect(page.locator("h1").getByText("Disiapkan", { exact: true })).toBeVisible();
  await dispatchSigned(page);
  await expect(page.locator("h1").getByText("Dikirim", { exact: true })).toBeVisible();
  const shipmentPath = new URL(page.url()).pathname;
  const shipmentId = shipmentPath.split("/").pop();

  const lakuu = await (await browser.newContext()).newPage();
  await signIn(lakuu, { email: "admin.lakuu@example.com", password: "password123" });
  // Kartu Kiriman Masuk di dashboard outlet menunggu diperiksa.
  await expect(lakuu.getByRole("link", { name: "Periksa Kiriman Masuk" })).toBeVisible();
  await expect(lakuu.getByText(/\d+ kiriman menunggu/)).toBeVisible();
  await lakuu.goto(`/outlet/shipments/${shipmentId}`);
  await expect(lakuu.getByText("Dikirim 2 kg")).toBeVisible();
  await expect(lakuu.getByLabel("Jumlah Gula pasir yang diterima")).toHaveValue("2");
  await signReceipt(lakuu);
  await lakuu.getByRole("button", { name: "Diterima" }).click();
  await lakuu.getByRole("button", { name: "Ya, terima" }).click();
  // Tetap di rincian kiriman; nama dan tanda tangan langsung tersimpan sebagai arsip.
  await expect(lakuu.getByRole("img", { name: "Tanda tangan Budi" })).toBeVisible();

  // Kiriman yang sudah diterima terkunci: tombol Ubah dan Batalkan hilang.
  await page.reload();
  await expect(page.locator("h1").getByText("Diterima", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ubah" })).toHaveCount(0);
});

test("jumlah melebihi stok Pusat ditandai di kolomnya dan tidak bisa disiapkan", async ({
  page,
}) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/shipments/new");
  await page.waitForLoadState("networkidle");
  await chooseOption(page.getByLabel("Outlet tujuan"), "Tostii");
  await page.getByLabel("Pengantar").fill("Fasya");
  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await page.getByLabel("Jumlah baris 1").fill("999999");
  // Galat muncul begitu diketik, tidak menunggu tombol ditekan.
  await expect(page.getByText("Melebihi stok Pusat.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Jumlah baris 1")).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Siapkan kiriman" }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/super\/stock\/shipments\/new$/);
});

test("Super Admin membatalkan pengiriman dengan alasan", async ({ page }) => {
  await signIn(page, SUPER);
  await fillShipment(page, "Tostii", "1");
  await expect(page.getByText(/Kiriman disiapkan/)).toBeVisible();
  await page.getByRole("button", { name: "Batalkan" }).click();
  const dialog = page.getByRole("alertdialog");
  // Dialog menyebut kiriman yang dibatalkan dan akibatnya pada stok Pusat.
  await expect(dialog.getByRole("heading")).toHaveText(
    /^Batalkan kiriman SJ-\d{4}-\d{4} ke Tostii\?$/,
  );
  await expect(dialog.getByText("1 barang kembali ke stok Gudang Pusat.")).toBeVisible();
  // Alasan yang terlalu pendek diberi tahu batasnya, bukan disuruh menulis lagi.
  await page.getByLabel("Alasan pembatalan").fill("ok");
  await page.getByRole("button", { name: "Batalkan kiriman" }).click();
  await expect(dialog.getByText("Alasan minimal 3 huruf.")).toBeVisible();
  await page.getByLabel("Alasan pembatalan").fill("Salah outlet tujuan");
  await page.getByRole("button", { name: "Batalkan kiriman" }).click();
  // Kiriman yang dibatalkan tidak dihapus (Tahap 1 #4): tetap di rinciannya dengan status dan alasan.
  await expect(page).toHaveURL(/\/super\/stock\/shipments\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dibatalkan");
  await expect(page.getByText("Alasan: Salah outlet tujuan")).toBeVisible();
});

test("isian kiriman yang belum disimpan tidak hilang tanpa peringatan", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/shipments/new");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Pengantar").fill("Fasya");
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  const leaveNew = page.getByRole("alertdialog");
  await expect(leaveNew).toContainText("Kiriman belum disimpan");
  await leaveNew.getByRole("button", { name: "Kembali" }).click();
  await expect(page).toHaveURL(/\/super\/stock\/shipments\/new$/);

  await fillShipment(page, "Tostii", "1");
  await expect(page.getByText(/Kiriman disiapkan/)).toBeVisible();
  await page.getByRole("link", { name: "Ubah" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  // Halaman Kirim Barang yang tadi dibuka tetap tersimpan tersembunyi, jadi ambil kolom yang terlihat.
  const quantity = page.getByLabel("Jumlah baris 1").filter({ visible: true });
  await expect(quantity).toHaveValue("1");
  // Belum ada yang diubah: tidak ada yang perlu disimpan.
  await expect(
    page.getByRole("button", { name: "Simpan perubahan" }).filter({ visible: true }),
  ).toBeDisabled();
  await quantity.fill("2");
  await page.getByRole("link", { name: /^SJ-/ }).click();
  const leaveEdit = page.getByRole("alertdialog");
  await expect(leaveEdit).toContainText("Perubahan kiriman belum disimpan");
  await leaveEdit.getByRole("button", { name: "Kembali" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  // Sesudah disimpan, pindah ke rincian tanpa peringatan.
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  const confirmEdit = page.getByRole("alertdialog");
  await expect(confirmEdit).toContainText("Simpan perubahan kiriman ke Tostii?");
  await expect(confirmEdit).toContainText("1 kg → 2 kg · diubah");
  await confirmEdit.getByRole("button", { name: "Ya, simpan" }).click();
  await expect(page).toHaveURL(/\/super\/stock\/shipments\/\d+(\?saved=updated)?$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.getByText("Perubahan tersimpan.")).toBeVisible();
  await expect(page.getByRole("main").filter({ visible: true })).toContainText("2 kg");
});

test("fokus keyboard tidak hilang setelah dialog ditutup atau baris ditambah dan dihapus", async ({
  page,
}) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/shipments/new");
  await page.waitForLoadState("networkidle");
  await chooseOption(page.getByLabel("Outlet tujuan"), "Tostii");
  await page.getByLabel("Pengantar").fill("Fasya");
  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await page.getByLabel("Jumlah baris 1").fill("1");

  // Tambah barang: fokus ke kolom barang baris baru.
  await page.getByRole("button", { name: "Tambah barang" }).click();
  await expect(page.getByRole("combobox", { name: "Barang baris 2", exact: true })).toBeFocused();
  // Hapus baris 2: fokus ke baris yang tersisa.
  await page.getByRole("button", { name: "Hapus barang baris 2" }).click();
  await expect(page.getByRole("combobox", { name: "Barang baris 1", exact: true })).toBeFocused();

  // Dialog konfirmasi ditutup dengan Esc: fokus kembali ke tombol simpan.
  const save = page.getByRole("button", { name: "Siapkan kiriman" });
  await save.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(save).toBeFocused();

  // Peringatan meninggalkan isian dibatalkan: fokus kembali ke tautan yang tadi dipilih.
  const dashboard = page.getByRole("link", { name: "Dashboard", exact: true });
  await dashboard.focus();
  await page.keyboard.press("Enter");
  const leave = page.getByRole("alertdialog");
  await expect(leave).toContainText("Kiriman belum disimpan");
  await leave.getByRole("button", { name: "Kembali" }).click();
  await expect(dashboard).toBeFocused();
});

test("halaman pengiriman tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const target of ["/super/stock/shipments", "/super/stock/shipments/new"]) {
    await page.goto(target);
    await expectNoHorizontalScroll(page);
  }
});

test("daftar pengiriman dibagi per halaman", async ({ page }) => {
  await signIn(page, SUPER);
  await page.goto("/super/stock/shipments");
  const rows = page.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  // Jumlah kiriman bulan ini bergantung pada data uji, jadi kaki tabel dibaca dulu: satu halaman
  // menulis "N kiriman", lebih dari satu halaman menulis "Menampilkan 1–25 dari N kiriman".
  const footer = page.getByRole("status").filter({ hasText: /kiriman$/ });
  const text = (await footer.textContent()) ?? "";
  const total = Number(text.match(/([\d.]+) kiriman$/)![1].replace(/\./g, ""));
  expect(await rows.count()).toBe(Math.min(total, 25));
  if (total > 25) expect(text).toMatch(/^Menampilkan 1–25 dari [\d.]+ kiriman$/);
  else expect(text).toBe(`${total} kiriman`);
});
