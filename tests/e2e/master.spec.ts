import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, login, signIn, SUPER, unique } from "./helpers";

test.describe.configure({ mode: "serial" });

test("Super Admin menambah barang, membuka rinciannya, lalu menghapusnya", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  const code = `TES-${unique()}`.toUpperCase();

  await signIn(page, SUPER);
  await page.goto("/super/items");
  await page.getByRole("button", { name: "Tambah barang" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Kode").fill(code);
  await dialog.getByLabel("Nama barang").fill(`Barang uji ${code}`);
  await dialog.getByLabel("Kategori").selectOption({ label: "Bahan" });
  await dialog.getByLabel("Satuan", { exact: true }).selectOption("kg");
  await dialog.getByLabel("Harga per satuan").fill("18.000");
  // Barang baru langsung didaftarkan ke semua gudang (bawaan dicentang).
  await expect(dialog.getByLabel("Pusat")).toBeChecked();
  await dialog.getByRole("button", { name: "Simpan barang" }).click();

  // Setelah tersimpan, langsung pindah ke rincian barang.
  await expect(page).toHaveURL(/\/super\/items\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: `Barang uji ${code}` })).toBeVisible();
  // Halaman sebelumnya disimpan tersembunyi oleh Next.js, jadi pemeriksaan dibatasi ke bagian
  // rincian yang terlihat (dikenali dari judul bagiannya).
  const section = (title: string) =>
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(section("Harga per satuan").getByText(/Rp\s18\.000 \/ kg/)).toBeVisible();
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

test("Super Admin menambah karyawan, karyawan wajib ganti kata sandi saat login pertama", async ({
  browser,
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "hp", "Alur tambah data cukup diuji sekali di laptop.");
  const id = unique();
  const email = `uji.${id}@example.com`;

  await signIn(page, SUPER);
  await page.goto("/super/employees");
  await page.getByRole("button", { name: "Tambah karyawan" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nama").fill(`Karyawan ${id}`);
  await dialog.getByLabel("Outlet").selectOption({ label: "Lakuu" });
  await dialog.getByLabel("Jabatan").fill("Kasir");
  await dialog.getByLabel("Email untuk login").fill(email);
  await dialog.getByRole("button", { name: "Simpan karyawan" }).click();

  // Kata sandi sementara dibuat sistem dan hanya tampil sekali.
  const issued = page.getByRole("dialog", { name: "Akun karyawan dibuat" });
  const password = (await issued.getByLabel("Kata sandi sementara").textContent()) ?? "";
  expect(password).toMatch(/^[A-Za-z2-9]{12}$/);
  await issued.getByRole("button", { name: "Sudah dicatat" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("row", { name: new RegExp(`Karyawan ${id}`) })).toContainText(
    "Belum mengganti kata sandi",
  );

  // Login pertama karyawan baru di browser terpisah.
  const employee = await (await browser.newContext()).newPage();
  await login(employee, { email, password });
  await expect(employee).toHaveURL(/\/change-password$/);
  await employee.getByLabel("Kata sandi saat ini").fill(password);
  await employee.getByLabel("Kata sandi baru (minimal 8 karakter)").fill("kataSandiBaru1");
  await employee.getByLabel("Ulangi kata sandi baru").fill("kataSandiBaru1");
  await employee.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(employee).toHaveURL(/\/outlet\/home$/);
  await expect(employee.getByRole("heading", { name: `Halo, Karyawan ${id}` })).toBeVisible();

  // Dinonaktifkan Super Admin dari rincian karyawan: sesi karyawan langsung berakhir.
  await page.reload();
  await page
    .getByRole("link", { name: `Karyawan ${id}` })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1, name: `Karyawan ${id}` })).toBeVisible();
  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Aktifkan kembali" })).toBeVisible();

  await employee.goto("/outlet/home");
  await expect(employee).toHaveURL(/\/login$/);
});

test("halaman master tidak bisa digeser ke samping", async ({ page }) => {
  await signIn(page, SUPER);
  for (const path of [
    "/super/items",
    "/super/items/categories",
    "/super/employees",
    "/super/stock",
  ]) {
    await page.goto(path);
    await expectNoHorizontalScroll(page);
  }
});
