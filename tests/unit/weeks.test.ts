import { describe, expect, it } from "vitest";

import { weekIndexOf, weeksBetween } from "@/lib/weeks";

describe("minggu dalam bulan", () => {
  it("Senin–Minggu, dipotong di batas bulan", () => {
    // 1 Desember 2026 hari Selasa, 31 Desember hari Kamis.
    expect(weeksBetween("2026-12-01", "2026-12-31")).toEqual([
      { from: "2026-12-01", to: "2026-12-06" },
      { from: "2026-12-07", to: "2026-12-13" },
      { from: "2026-12-14", to: "2026-12-20" },
      { from: "2026-12-21", to: "2026-12-27" },
      { from: "2026-12-28", to: "2026-12-31" },
    ]);
  });

  it("bulan yang dimulai hari Minggu punya minggu pertama satu hari", () => {
    // 1 November 2026 hari Minggu.
    const weeks = weeksBetween("2026-11-01", "2026-11-30");
    expect(weeks[0]).toEqual({ from: "2026-11-01", to: "2026-11-01" });
    expect(weeks.at(-1)).toEqual({ from: "2026-11-30", to: "2026-11-30" });
    expect(weeks).toHaveLength(6);
    expect(weekIndexOf(weeks, "2026-11-02")).toBe(1);
    expect(weekIndexOf(weeks, "2026-12-01")).toBe(-1);
  });
});
