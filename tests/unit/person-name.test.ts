import { describe, expect, it } from "vitest";

import { formatPersonName } from "@/lib/person-name";

describe("formatPersonName", () => {
  it("merapikan spasi dan huruf kapital setiap kata", () => {
    expect(formatPersonName("  budi   SANTOSO ")).toBe("Budi Santoso");
    expect(formatPersonName("fasya")).toBe("Fasya");
    expect(formatPersonName("siti nur-HALIZA")).toBe("Siti Nur-Haliza");
    expect(formatPersonName("   ")).toBe("");
  });
});
