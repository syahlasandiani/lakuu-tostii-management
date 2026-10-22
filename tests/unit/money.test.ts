import { describe, expect, it } from "vitest";

import { parseMoney, rewriteMoney } from "@/lib/money";

// Spesifikasi 3.2: kolom harga dan rupiah. Titik hanya pemisah ribuan.
describe("kolom harga dan rupiah (spesifikasi 3.2)", () => {
  it("harga: titik ribuan, koma desimal, awalan Rp boleh", () => {
    const price = (text: string) => parseMoney(text, { allowDecimals: true });
    expect(price("17.000")).toEqual({ kind: "valid", value: "17000" });
    expect(price("Rp 17.000,50")).toEqual({ kind: "valid", value: "17000.5" });
    expect(price("530,5")).toEqual({ kind: "valid", value: "530.5" });
  });

  it("rupiah: bulat, dengan atau tanpa titik ribuan", () => {
    expect(parseMoney("850.000")).toEqual({ kind: "valid", value: "850000" });
    expect(parseMoney("850000")).toEqual({ kind: "valid", value: "850000" });
  });

  it("menolak dengan pesan yang persis", () => {
    const message = (text: string, allowDecimals = true) => {
      const parsed = parseMoney(text, { allowDecimals });
      return parsed.kind === "invalid" ? parsed.message : null;
    };
    const ambiguous =
      "Titik hanya untuk pemisah ribuan, misalnya 17.000. Untuk desimal pakai koma.";
    expect(message("17.00")).toBe(ambiguous);
    expect(message("1.5")).toBe(ambiguous);
    expect(message("abc")).toBe("Isi dengan angka, misalnya 17.000.");
    expect(message("-5")).toBe("Angka tidak boleh kurang dari 0.");
    expect(message("17,505")).toBe("Paling banyak 2 angka di belakang koma, misalnya 530,5.");
    expect(message("17.000,50", false)).toBe("Rupiah harus bilangan bulat, tanpa koma.");
    expect(message("1234567890123")).toBe("Angka terlalu besar.");
    expect(parseMoney("")).toEqual({ kind: "empty" });
  });

  it("isian ditulis ulang saat ditinggalkan", () => {
    expect(rewriteMoney("17000")).toBe("17.000");
    expect(rewriteMoney("17000,5", { allowDecimals: true })).toBe("17.000,5");
    expect(rewriteMoney("17.00")).toBe("17.00");
  });
});
