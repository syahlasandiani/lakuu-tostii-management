import { describe, expect, it } from "vitest";

import { formatIncrease, priceIncrease } from "@/lib/price-alert";

describe("peringatan kenaikan harga", () => {
  it("hanya kenaikan lebih dari 20% yang diperingatkan", () => {
    expect(priceIncrease(20_400, 17_000)).toBeNull(); // tepat 20%
    expect(priceIncrease(20_401, 17_000)).not.toBeNull();
    expect(formatIncrease(priceIncrease(21_250, 17_000)!)).toBe("25%");
  });

  it("harga turun atau tanpa pembanding tidak diperingatkan", () => {
    expect(priceIncrease(10_000, 17_000)).toBeNull();
    expect(priceIncrease(30_000, null)).toBeNull();
    expect(priceIncrease(30_000, 0)).toBeNull();
    expect(priceIncrease(0, 17_000)).toBeNull();
  });
});
