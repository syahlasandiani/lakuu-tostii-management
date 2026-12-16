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
  // Daftar outlet berbentuk tabel yang sama dengan Super Admin.
  await lakuu.goto("/outlet/requests");
  await expect(lakuu.getByRole("columnheader", { name: "Diminta oleh" }).first()).toBeVisible();
  await expect(
    lakuu.getByRole("link", { name: /^Rincian permintaan PS-.* dari Lakuu$/ }).first(),
  ).toBeVisible();

  await signIn(page, SUPER);
  // Daftar permintaan Super Admin berbentuk tabel seperti tab Kiriman.
  await page.goto("/super/stock/requests");
  await expect(page.getByRole("columnheader", { name: "Diminta oleh" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^Rincian permintaan PS-.* dari Lakuu$/ }).last(),
  ).toBeVisible();
  await page.goto(`/super/stock/requests/${requestId}`);
  await expect(page.getByText(/catatan: Uji permintaan/)).toBeVisible();
  // Dialog Tolak: kursor langsung di kolom alasan; alasan kosong ditandai di kolomnya.
  await page.getByRole("button", { name: "Tolak" }).click();
  await expect(page.getByLabel("Alasan penolakan")).toBeFocused();
  await page.getByRole("button", { name: "Tolak permintaan" }).click();
  await expect(page.getByText("Tulis alasan penolakan.", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Alasan penolakan")).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Kembali" }).click();
  await page.getByRole("link", { name: "Setujui dan siapkan" }).click();
  await expect(page.getByLabel("Outlet tujuan")).toBeDisabled();
  await expect(page.getByLabel("Jumlah baris 1")).toHaveValue("1");
  // Jumlah yang diminta outlet tetap terlihat walau jumlah kirim diubah.
  await page.getByLabel("Jumlah baris 1").fill("2");
  await expect(page.getByText("Diminta 1 kg", { exact: true })).toBeVisible();
  await page.getByLabel("Pengantar").fill("Fasya");
  await page.getByRole("button", { name: "Setujui dan siapkan" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    /^Setujui permintaan PS-\d{4}-\d{4} dan siapkan kiriman ke Lakuu\?/,
  );
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, setujui" }).click();
  await expect(page.getByText("Permintaan disetujui, kiriman disiapkan.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Permintaan PS-/ })).toBeVisible();
  // Mengubah kiriman dari permintaan: outlet tetap terkunci dan jumlah yang diminta tetap terlihat.
  await page.getByRole("link", { name: "Ubah" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  const outlet = page.getByLabel("Outlet tujuan").filter({ visible: true });
  await expect(outlet).toBeDisabled();
  await expect(
    page.getByText(/^Permintaan PS-.+ dari Lakuu/).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Jumlah baris 1").filter({ visible: true })).toHaveValue("2");
  await expect(
    page.getByText("Diminta 1 kg", { exact: true }).filter({ visible: true }),
  ).toBeVisible();

  // Rincian permintaan yang sudah disetujui kembali ke kirimannya, bukan ke daftar yang menunggu.
  await page.goto(`/super/stock/requests/${requestId}`);
  await expect(
    page.getByRole("link", { name: /^Kiriman SJ-\d{4}-\d{4}$/ }).filter({ visible: true }),
  ).toBeVisible();

  // Outlet melihat permintaannya disetujui, dan aktivitasnya tercatat di riwayat outlet.
  await lakuu.goto(`/outlet/requests/${requestId}`);
  // Setelah disetujui, status permintaan mengikuti kirimannya: baru disiapkan, belum hijau.
  await expect(lakuu.locator("h1").getByText("Disiapkan", { exact: true })).toBeVisible();
  // Kartu kiriman hanya menyebut nomornya; kata "Dikirim" baru muncul setelah barang berangkat.
  await expect(lakuu.getByText(/^Kiriman SJ-/)).toBeVisible();
  await expect(lakuu.getByRole("columnheader", { name: "Disetujui" })).toBeVisible();
  // Jumlah kirim diubah Super Admin (1 kg menjadi 2 kg): ditulis, bukan hanya diberi warna.
  await expect(lakuu.getByText("2 kg · diubah", { exact: true })).toBeVisible();
  await lakuu.goto("/outlet/audit");
  // Riwayat berbentuk tabel; yang dicek hanya yang terlihat.
  await expect(
    lakuu
      .getByText(/^Menyetujui permintaan PS-\d{4}-\d{4} dari Lakuu$/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await expect(
    lakuu
      .getByText(/^Membuat permintaan PS-\d{4}-\d{4} untuk Lakuu$/)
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

// Critique Permintaan Stok (12 Desember 2026): galat tampil di kolomnya, tanpa notifikasi merah
// ganda, hilang begitu kolomnya diperbaiki; barang yang sudah dipilih tidak ditawarkan lagi.
test("form permintaan menandai kolom yang salah dan tidak menawarkan barang dua kali", async ({
  page,
}) => {
  await signIn(page, LAKUU);
  await page.goto("/outlet/requests/new");
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Kirim permintaan" }).click();
  const item = page.getByRole("combobox", { name: "Barang baris 1", exact: true });
  await expect(item).toHaveAttribute("aria-invalid", "true");
  await expect(item).toBeFocused();
  await expect(page.getByText("Pilih barang.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "1 isian perlu diperbaiki" })).toBeVisible();
  // Daftar pilihan tidak terbuka sendiri, jadi pesan galat di bawah kolom tidak tertutup.
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await expect(page.getByText("Pilih barang.", { exact: true })).toBeHidden();
  await page.getByLabel("Jumlah baris 1").fill("0");
  await expect(page.getByText("Isi jumlah lebih dari 0.", { exact: true })).toBeVisible();
  await page.getByLabel("Jumlah baris 1").fill("2");
  await expect(page.getByText("Isi jumlah lebih dari 0.", { exact: true })).toBeHidden();
  await expect(page.getByRole("button", { name: /isian perlu diperbaiki/ })).toBeHidden();

  await page.getByRole("button", { name: "Tambah barang" }).click();
  const second = page.getByRole("combobox", { name: "Barang baris 2", exact: true });
  await second.click();
  await second.fill("Gula pasir");
  await expect(page.getByRole("option", { name: /^Gula pasir/ })).toHaveCount(0);
});

// Permintaan yang dibatalkan menyebut siapa yang membatalkan dan kapan (dari Riwayat Aktivitas).
test("permintaan yang dibatalkan menyebut siapa yang membatalkan", async ({ page }) => {
  await signIn(page, LAKUU);
  await page.goto("/outlet/requests/new");
  await page.waitForLoadState("networkidle");
  await chooseItem(page, "Barang baris 1", "Gula pasir");
  await page.getByLabel("Jumlah baris 1").fill("1");
  await page.getByRole("button", { name: "Kirim permintaan" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, kirim" }).click();
  await expect(page.locator("h1").getByText("Diminta", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Batalkan permintaan" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ya, batalkan" }).click();
  await expect(page.locator("h1").getByText("Dibatalkan", { exact: true })).toBeVisible();
  await expect(page.getByText(/dibatalkan Admin Lakuu, /)).toBeVisible();
});
