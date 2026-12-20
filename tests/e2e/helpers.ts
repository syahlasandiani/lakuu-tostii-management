import { expect, type Locator, type Page } from "@playwright/test";

export const SUPER = { email: "fasya@example.com", password: "password123" };
export const TOSTII = { email: "admin.tostii@example.com", password: "password123" };

export async function login(page: Page, account: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Masuk" }).click();
}

// Login lalu menunggu sampai benar-benar keluar dari halaman login.
export async function signIn(page: Page, account: { email: string; password: string }) {
  await login(page, account);
  await expect(page).not.toHaveURL(/\/login$/);
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
}

// Memilih barang di pemilih yang bisa dicari: ketik namanya, lalu klik pilihannya.
export async function chooseItem(page: Page, label: string, name: string) {
  const combobox = page.getByRole("combobox", { name: label, exact: true });
  await combobox.click();
  await combobox.fill(name);
  await page
    .getByRole("option", { name: new RegExp(`^${name}`) })
    .first()
    .click();
}

// Nama unik per jalannya tes, supaya tes bisa diulang tanpa menghapus data.
export const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;

// Outlet baru yang dibuat global-setup untuk jalannya pengujian ini (belum punya riwayat stok).
export function freshOutlet() {
  const name = process.env.E2E_OUTLET_NAME;
  const email = process.env.E2E_OUTLET_EMAIL;
  if (!name || !email) throw new Error("Outlet uji belum dibuat global-setup.");
  return { name, id: process.env.E2E_OUTLET_ID!, account: { email, password: "password123" } };
}

// Memilih di daftar pilihan (komponen Select): buka daftarnya, lalu klik pilihan menurut teksnya.
export async function chooseOption(select: Locator, label: string) {
  await select.click();
  await select.page().getByRole("option", { name: label, exact: true }).click();
}

// Mengisi nama penerima dan menggambar satu coretan di kotak tanda tangan (form terima kiriman).
// Menggores satu tanda tangan di kotak tanda tangan (penerima, pengirim, atau pengantar).
async function drawSignature(page: Page, who: string) {
  const pad = page.getByLabel(`Kotak tanda tangan ${who}`);
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 90, { steps: 8 });
  await page.mouse.move(box.x + 200, box.y + 50, { steps: 8 });
  await page.mouse.up();
}

export async function signReceipt(page: Page, name = "Budi") {
  await page.getByLabel("Nama penerima").fill(name);
  await drawSignature(page, "penerima");
}

// Super Admin menekan Kirim di rincian kiriman yang masih Disiapkan, lalu pengirim (dan pengantar,
// bila bukan pengirim sendiri) menandatangani surat jalan (keputusan 18 Desember 2026). Nama
// pengirim sudah terisi nama Super Admin.
export async function dispatchSigned(page: Page) {
  await page.getByRole("button", { name: "Kirim", exact: true }).click();
  const dialog = page.getByRole("alertdialog");
  await drawSignature(page, "pengirim");
  if (await dialog.getByLabel("Nama pengantar").isVisible()) {
    await drawSignature(page, "pengantar");
  }
  await dialog.getByRole("button", { name: "Kirim sekarang" }).click();
  await expect(dialog).toBeHidden();
}
