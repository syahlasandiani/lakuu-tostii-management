import { describe, expect, it } from "vitest";

import { parseQuantity, roundQuantity } from "@/lib/quantity";

// Aturan baca angka di kolom jumlah: titik dan koma sama-sama desimal.
describe("parseQuantity", () => {
  it("membaca titik dan koma sebagai desimal", () => {
    expect(parseQuantity("0.5")).toMatchObject({ kind: "valid", value: 0.5 });
    expect(parseQuantity("0,5")).toMatchObject({ kind: "valid", value: 0.5 });
  });

  it("menandai pola ribuan yang ambigu", () => {
    expect(parseQuantity("1.500")).toMatchObject({
      kind: "valid",
      value: 1.5,
      ambiguous: true,
      thousandsValue: 1500,
    });
    expect(parseQuantity("0.125")).toMatchObject({ ambiguous: false });
  });

  it("menolak teks, angka negatif, dan satuan yang diketik", () => {
    expect(parseQuantity("abc").kind).toBe("invalid");
    expect(parseQuantity("-2").kind).toBe("invalid");
    expect(parseQuantity("1 kg").kind).toBe("invalid");
  });

  it("menganggap isian kosong sebagai belum diisi", () => {
    expect(parseQuantity("  ").kind).toBe("empty");
  });
});

describe("roundQuantity", () => {
  it("membulatkan ke 3 angka di belakang koma", () => {
    expect(roundQuantity(0.1 + 0.2)).toBe(0.3);
    expect(roundQuantity(500 * 0.001)).toBe(0.5);
  });
});
