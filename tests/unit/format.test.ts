import { describe, expect, it } from "vitest";

import {
  formatDateKey,
  formatDuration,
  formatLongDate,
  formatMonth,
  formatQuantity,
  formatRupiah,
  formatThousands,
} from "@/lib/format";

// Format angka Indonesia: titik ribuan, koma desimal.
describe("format angka", () => {
  it("menulis jumlah dengan satuan", () => {
    expect(formatQuantity(0.5, "kg")).toBe("0,5 kg");
    expect(formatQuantity(1500, "gr")).toBe("1.500 gr");
  });

  // Spesifikasi 3.2: tanpa spasi; negatif "-Rp75.000".
  it("menulis rupiah tanpa desimal", () => {
    expect(formatRupiah(1570000)).toBe("Rp1.570.000");
    expect(formatRupiah(-75000)).toBe("-Rp75.000");
    expect(formatRupiah(0)).toBe("Rp0");
  });

  it("menulis ribuan tanpa Rp", () => {
    expect(formatThousands(1038400)).toBe("1.038.400");
  });
});

// Spesifikasi 3.1: nama bulan dan hari dari tabel sendiri; nama bulan lengkap (keputusan pemilik).
describe("format tanggal", () => {
  it("menulis tanggal, tanggal panjang, dan bulan", () => {
    expect(formatDateKey("2026-10-13")).toBe("13 Oktober 2026");
    expect(formatMonth("2026-08")).toBe("Agustus 2026");
    // 13 Oktober 2026 pukul 21.30 WIB.
    expect(formatLongDate(new Date("2026-10-13T14:30:00Z"))).toBe("Selasa, 13 Oktober 2026");
  });
});

describe("menu aktif", () => {
  it("memilih menu atau tab dengan alamat paling cocok", async () => {
    const { activeHref } = await import("@/lib/navigation");
    const hrefs = ["/super/stock", "/super/stock/purchases", "/super/stock/shipments"];
    expect(activeHref("/super/stock/purchases/12/edit", hrefs)).toBe("/super/stock/purchases");
    expect(activeHref("/super/stock/opening", hrefs)).toBe("/super/stock");
    expect(activeHref("/super/dashboard", hrefs)).toBeNull();
    expect(activeHref(null, hrefs)).toBeNull();
  });
});

describe("lama waktu", () => {
  it("menit, jam, lalu hari", () => {
    expect(formatDuration(0)).toBe("0 menit");
    expect(formatDuration(44.6)).toBe("45 menit");
    expect(formatDuration(120)).toBe("2 jam");
    expect(formatDuration(200)).toBe("3 jam 20 menit");
    expect(formatDuration(1440)).toBe("1 hari");
    // Mulai 1 hari, menit tidak ditulis.
    expect(formatDuration(1440 + 4 * 60 + 30)).toBe("1 hari 4 jam");
  });
});
