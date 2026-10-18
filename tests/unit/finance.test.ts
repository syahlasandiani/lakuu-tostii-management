import { describe, expect, it } from "vitest";

import {
  costOfGoodsSold,
  dailyRevenueSummary,
  partnerSettlement,
  profitAndLoss,
  toPackQuantity,
  wage,
} from "@/server/finance";

// Angka diambil dari spreadsheet lama (ditulis dalam ribuan di sana, di sini dalam rupiah).
describe("rumus dari spreadsheet lama", () => {
  it("OMZET: total dan saldo tunai harian (Lakuu FIB, 1 September)", () => {
    expect(dailyRevenueSummary({ cash: 369_000, qris: 2_216_000, cashExpense: 65_000 })).toEqual({
      total: "2585000",
      cashBalance: "304000",
    });
    expect(
      dailyRevenueSummary({ cash: 100_000, qris: 200_000, transfer: 50_000, online: 25_000 }).total,
    ).toBe("375000");
  });

  it("stok bulanan: nilai = jumlah × harga, termasuk jumlah pecahan", () => {
    const result = costOfGoodsSold([
      { quantity: "136", pricePerUnit: "37000" }, // Espresso
      { quantity: "2.729", pricePerUnit: "110000" }, // Tofico butterscotch
      { quantity: "747", pricePerUnit: "2200" }, // Matcha powder
    ]);
    expect(result.lines).toEqual(["5032000", "300190", "1643400"]);
    expect(result.total).toBe("6975590");
  });

  it("RUGI LABA April Lakuu FIB sama persis dengan spreadsheet", () => {
    const result = profitAndLoss({
      revenue: [6_467_000, 23_609_000],
      costOfGoodsSold: 15_467_021,
      // pegawai, central, insentif, konten, listrik, sewa, buku omzet
      operatingExpenses: [1_668_000, 300_000, 75_000, 622_844, 204_999, 1_667_000, 40_000],
    });
    expect(result).toMatchObject({
      revenue: "30076000",
      grossProfit: "14608979",
      operatingExpenses: "4577843",
      netProfit: "10031136",
      sharePerPartner: "5015568",
      costRatioPercent: "51.4",
    });
  });

  it("RUGI LABA September Lakuu FIB memakai laba kotor, bukan HPP (koreksi spreadsheet)", () => {
    const result = profitAndLoss({
      revenue: [7_532_000, 42_813_000],
      costOfGoodsSold: 25_645_120,
      operatingExpenses: [3_192_000, 300_000, 550_000, 258_750, 1_667_000, 25_000],
    });
    expect(result.grossProfit).toBe("24699880");
    // Spreadsheet menulis 19.652.370 karena menghitung HPP − biaya.
    expect(result.netProfit).toBe("18707130");
    expect(result.sharePerPartner).toBe("9353565");
  });

  it("bagi hasil pemilik: bagian laba + talangan − yang sudah diambil (September)", () => {
    expect(partnerSettlement({ profitShare: 9_826_185, advanced: [8_739_710] })).toBe("18565895");
    expect(
      partnerSettlement({
        profitShare: 9_826_185,
        advanced: [12_524_410, 258_750],
        withdrawn: [14_203_561],
      }),
    ).toBe("8405784");
  });

  it("gaji: jam kerja × tarif + insentif (Ali, Agustus)", () => {
    const shifts = [
      ["07:30", "17:00"],
      ["07:30", "17:00"],
      ["07:30", "17:00"],
      ["08:00", "17:00"],
      ["08:00", "17:00"],
      ["07:00", "17:00"],
      ["07:30", "17:00"],
      ["07:30", "17:00"],
    ].map(([start, end]) => ({ start, end }));
    expect(wage({ shifts, hourlyRate: 6000, incentives: Array<number>(7).fill(25_000) })).toEqual({
      hours: "75.5",
      base: "453000",
      incentives: "175000",
      total: "628000",
    });
    expect(() => wage({ shifts: [{ start: "7", end: "17:00" }], hourlyRate: 6000 })).toThrow();
  });

  it("konversi isi ke jumlah kemasan seperti sel 330/500", () => {
    expect(toPackQuantity(330, 500)).toBe("0.66");
    expect(toPackQuantity(639, 250)).toBe("2.556");
    expect(toPackQuantity(300 + 1000, 500)).toBe("2.6");
    expect(() => toPackQuantity(1, 0)).toThrow();
  });
});
