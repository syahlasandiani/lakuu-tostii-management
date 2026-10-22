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
