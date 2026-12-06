import { describe, expect, it } from "vitest";

import { roundUpFor, suggestStockLevels } from "@/lib/stock-suggestion";

describe("saran stok minimum dan target", () => {
  it("minimum 1 hari, target 4 hari pemakaian", () => {
    expect(suggestStockLevels(2.5, "liter")).toEqual({ minStock: 2.5, targetStock: 10 });
    expect(suggestStockLevels(30, "pcs")).toEqual({ minStock: 30, targetStock: 120 });
  });

  it("dibulatkan ke atas menurut satuan", () => {
    expect(roundUpFor("pcs", 12.1)).toBe(13);
    expect(roundUpFor("gram", 140.2)).toBe(141);
    expect(roundUpFor("kg", 1.23)).toBe(1.3);
    // 0,1 × 3 tidak naik menjadi 0,4 karena galat pecahan.
    expect(roundUpFor("kg", 0.1 * 3)).toBe(0.3);
  });
});
