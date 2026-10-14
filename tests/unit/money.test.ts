import { describe, expect, it } from "vitest";

import { parseMoney } from "@/lib/money";
import { parseQuantity } from "@/lib/quantity";

// Kasus uji wajib 10: jumlah "0.5" dan "0,5" sama-sama 0,5; harga "17.000" berarti 17000.
describe("kasus uji 10: aturan input angka", () => {
  it("jumlah: titik dan koma sama-sama desimal", () => {
    expect(parseQuantity("0.5")).toMatchObject({ kind: "valid", value: 0.5 });
    expect(parseQuantity("0,5")).toMatchObject({ kind: "valid", value: 0.5 });
  });

  it("harga: titik adalah pemisah ribuan", () => {
    expect(parseMoney("17.000")).toEqual({ kind: "valid", value: "17000" });
    expect(parseMoney("Rp 1.570.000")).toEqual({ kind: "valid", value: "1570000" });
    expect(parseMoney("17000")).toEqual({ kind: "valid", value: "17000" });
  });

  it("harga per satuan boleh memakai koma desimal bila diizinkan", () => {
    expect(parseMoney("17.000,50", { allowDecimals: true })).toEqual({
      kind: "valid",
      value: "17000.50",
    });
    expect(parseMoney("17.000,50").kind).toBe("invalid");
  });

  it("menolak format yang salah", () => {
    expect(parseMoney("17.00").kind).toBe("invalid");
    expect(parseMoney("1,5").kind).toBe("invalid");
    expect(parseMoney("abc").kind).toBe("invalid");
    expect(parseMoney("").kind).toBe("empty");
  });
});
