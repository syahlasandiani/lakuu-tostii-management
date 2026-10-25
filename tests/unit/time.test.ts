import { describe, expect, it } from "vitest";

import { samePeriodLastMonth } from "@/server/time";

describe("samePeriodLastMonth", () => {
  it("tanggal 1 sampai tanggal yang sama bulan lalu", () => {
    expect(samePeriodLastMonth("2026-10-24")).toEqual({ from: "2026-09-01", to: "2026-09-24" });
  });

  it("dipotong ke akhir bulan bila bulan lalu lebih pendek", () => {
    expect(samePeriodLastMonth("2026-03-31")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("Januari dibandingkan dengan Desember tahun sebelumnya", () => {
    expect(samePeriodLastMonth("2027-01-15")).toEqual({ from: "2026-12-01", to: "2026-12-15" });
  });
});
