import { expect, test } from "@playwright/test";

import { chooseOption, expectNoHorizontalScroll, login, signIn, SUPER, unique } from "./helpers";

test.describe.configure({ mode: "serial" });

test("Super Admin menambah barang, membuka rinciannya, lalu menghapusnya", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  const code = `TES-${unique()}`.toUpperCase();

  await signIn(page, SUPER);
  await page.goto("/super/items");
  // Tambah barang membuka halaman sendiri, bukan jendela pop-up.
  await page.getByRole("link", { name: "Tambah barang" }).click();
  await expect(page).toHaveURL(/\/super\/items\/new$/);
  await page.getByLabel("Kode").fill(code);
  await page.getByLabel("Nama barang").fill(`Barang uji ${code}`);
  // Sakelar wajib kedaluwarsa mengikuti kategori: menyala untuk barang mudah basi.
  const expiry = page.getByRole("switch", { name: "Wajib tanggal kedaluwarsa" });
  await chooseOption(page.getByLabel("Kategori", { exact: true }), "Bahan Olahan");
  await expect(expiry).toHaveAttribute("aria-checked", "true");
  await chooseOption(page.getByLabel("Kategori", { exact: true }), "Bahan Kering");
  await expect(expiry).toHaveAttribute("aria-checked", "false");
  await chooseOption(page.getByLabel("Satuan", { exact: true }), "kg");
  await page.getByLabel("Harga per satuan").fill("18.000");
  // Barang baru langsung didaftarkan ke semua gudang (sakelar bawaan menyala).
  await expect(page.getByRole("switch", { name: "Pusat" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Simpan barang" }).click();

  // Setelah tersimpan, langsung pindah ke rincian barang.
  await expect(page).toHaveURL(/\/super\/items\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: `Barang uji ${code}` })).toBeVisible();
  // Halaman sebelumnya disimpan tersembunyi oleh Next.js, jadi pemeriksaan dibatasi ke bagian
  // rincian yang terlihat (dikenali dari judul bagiannya).
  const section = (title: string) =>
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(section("Harga master").getByText(/Rp18\.000 \/ kg/)).toBeVisible();
  await expect(section("Gudang").getByText("Belum terdaftar")).toHaveCount(0);

  // Barang yang belum dipakai dihapus permanen dan hilang dari daftar.
  await page.getByRole("button", { name: "Hapus barang" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Hapus" }).click();
  await expect(page).toHaveURL(/\/super\/items$/);
  await expect(page.getByRole("link", { name: `Barang uji ${code}` })).toHaveCount(0);
});

test("Super Admin menambah dan mengganti nama kategori", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  const name = `Kategori ${unique()}`;

  await signIn(page, SUPER);
  await page.goto("/super/items/categories");
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page.getByRole("dialog").getByLabel("Nama kategori").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Simpan kategori" }).click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();

  // Nama yang sama dengan huruf berbeda ditolak.
  await page.getByRole("button", { name: "Tambah kategori" }).click();
  await page.getByRole("dialog").getByLabel("Nama kategori").fill(name.toUpperCase());
  await page.getByRole("dialog").getByRole("button", { name: "Simpan kategori" }).click();
  await expect(page.getByRole("dialog").getByText(/sudah ada/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Batal" }).click();

  await page.getByRole("button", { name: `Ubah nama ${name}` }).click();
  await page.getByRole("dialog").getByLabel("Nama kategori").fill(`${name} baru`);
  await page.getByRole("dialog").getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText(`${name} baru`, { exact: true })).toBeVisible();
});

test("Super Admin membuat akun admin outlet yang wajib ganti kata sandi saat login pertama", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  const id = unique();
  const name = `Admin ${id}`;
  const email = `uji.${id}@example.com`;

  await signIn(page, SUPER);
  await page.goto("/super/accounts");
  await page.getByRole("button", { name: "Tambah akun" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nama").fill(name);
  await chooseOption(dialog.getByLabel("Outlet"), "Lakuu");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByRole("button", { name: "Buat akun" }).click();

  // Kata sandi sementara dibuat sistem dan hanya tampil sekali.
  const issued = page.getByRole("dialog", { name: "Akun dibuat" });
  const password = (await issued.getByLabel("Kata sandi sementara").textContent()) ?? "";
  expect(password).toMatch(/^[A-Za-z2-9]{12}$/);
  await issued.getByRole("button", { name: "Sudah dicatat" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row).toContainText("Sandi sementara");

  // Login pertama admin outlet baru di browser terpisah.
  const outletAdmin = await (await browser.newContext()).newPage();
  await login(outletAdmin, { email, password });
  await expect(outletAdmin).toHaveURL(/\/change-password$/);
  await outletAdmin.getByLabel("Kata sandi lama").fill(password);
  await outletAdmin.getByLabel("Kata sandi baru (minimal 8 karakter)").fill("kataSandiBaru1");
  await outletAdmin.getByLabel("Ulangi kata sandi baru").fill("kataSandiBaru1");
  await outletAdmin.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(outletAdmin).toHaveURL(/\/outlet\/dashboard$/);
  // Dashboard admin outlet berjudul sama dengan Super Admin; nama outlet ada di kartu profil.
  await expect(outletAdmin.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();

  // Dinonaktifkan Super Admin: sesi admin outlet langsung berakhir.
  await row.getByRole("button", { name: `Nonaktifkan ${name}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(row).toBeHidden();

  await outletAdmin.goto("/outlet/dashboard");
  await expect(outletAdmin).toHaveURL(/\/login$/);
});

test("halaman master tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const path of [
    "/super/items",
    "/super/items/categories",
    "/super/accounts",
    "/super/stock",
  ]) {
    await page.goto(path);
    await expectNoHorizontalScroll(page);
  }
});
