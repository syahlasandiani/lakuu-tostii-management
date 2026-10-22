import { describe, expect, it } from "vitest";

import { parseQuantity, rewriteQuantity } from "@/lib/quantity";

// Spesifikasi 3.2: kolom jumlah. Titik dan koma sama-sama desimal; bentuk meragukan ditolak.
describe("kolom jumlah (spesifikasi 3.2)", () => {
  it("titik dan koma sama-sama dibaca desimal, hasilnya teks desimal baku", () => {
    expect(parseQuantity("0,5")).toEqual({ kind: "valid", value: 0.5, text: "0.5" });
    expect(parseQuantity("0.5")).toEqual({ kind: "valid", value: 0.5, text: "0.5" });
    expect(parseQuantity("1500")).toMatchObject({ text: "1500" });
    expect(parseQuantity("1.500")).toMatchObject({ text: "1.5" });
    expect(parseQuantity("2,250")).toMatchObject({ text: "2.25" });
    expect(parseQuantity("")).toEqual({ kind: "empty" });
  });

  it("menolak dengan pesan yang persis", () => {
    const message = (text: string, wholeOnly = false) => {
      const parsed = parseQuantity(text, { wholeOnly });
      return parsed.kind === "invalid" ? parsed.message : null;
    };
    expect(message("abc")).toBe("Jumlah harus berupa angka, misalnya 5 atau 0,5.");
    expect(message("-2")).toBe("Jumlah tidak boleh kurang dari 0.");
    expect(message("1.500,5")).toBe("Tulis jumlah tanpa pemisah ribuan, misalnya 1500 atau 0,5.");
    expect(message("0,1234")).toBe("Jumlah paling banyak 3 angka di belakang koma.");
    expect(message("2,5", true)).toBe("Barang bersatuan pcs harus bilangan bulat, misalnya 1500.");
    expect(message("123456789012")).toBe("Jumlah terlalu besar.");
    expect(message("2 kg")).toBe("Jumlah harus berupa angka, misalnya 5 atau 0,5.");
  });

  it("isian ditulis ulang saat ditinggalkan", () => {
    expect(rewriteQuantity("0.5")).toBe("0,5");
    expect(rewriteQuantity("007")).toBe("7");
    expect(rewriteQuantity("abc")).toBe("abc");
  });
});
