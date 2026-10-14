import { describe, expect, it } from "vitest";

import { formatQuantity, formatRupiah, formatThousands } from "@/lib/format";

// Format angka Indonesia: titik ribuan, koma desimal.
describe("format angka", () => {
  it("menulis jumlah dengan satuan", () => {
    expect(formatQuantity(0.5, "kg")).toBe("0,5 kg");
    expect(formatQuantity(1500, "gr")).toBe("1.500 gr");
  });

  it("menulis rupiah tanpa desimal", () => {
    expect(formatRupiah(17000).replace(/\s/g, " ")).toBe("Rp 17.000");
  });

  it("menulis ribuan tanpa Rp", () => {
    expect(formatThousands(1038400)).toBe("1.038.400");
  });
});
