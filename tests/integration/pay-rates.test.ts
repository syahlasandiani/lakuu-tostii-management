import { describe, expect, it } from "vitest";

import { addPayRate, deletePayRate, updatePayRate } from "@/server/services/payroll";
import { contextFor, inRollback, SUPER_EMAIL } from "../support/db";

const rate = (effectiveFrom: string, permanentRate = "6000") => ({
  effectiveFrom,
  permanentRate,
  internRate: "5000",
  incentive: "25000",
  incentiveThreshold: "2000000",
});

describe("tarif gaji", () => {
  it("tarif salah ketik bisa diubah, termasuk tanggalnya, dan dihapus", async () => {
    await inRollback(async (tx) => {
      const boss = await contextFor(tx, SUPER_EMAIL);
      await addPayRate(tx, boss, rate("2027-03-01", "6"));
      await updatePayRate(tx, boss, { ...rate("2027-03-02"), originalFrom: "2027-03-01" });
      const row = await tx.payRate.findUniqueOrThrow({
        where: { effectiveFrom: new Date("2027-03-02T00:00:00.000Z") },
      });
      expect(row.permanentRate.toString()).toBe("6000");
      await deletePayRate(tx, boss, "2027-03-02");
      expect(
        await tx.payRate.count({ where: { effectiveFrom: new Date("2027-03-02T00:00:00.000Z") } }),
      ).toBe(0);
      const logs = await tx.auditLog.findMany({
        where: { tableName: "pay_rates", recordId: String(row.id) },
      });
      expect(logs.map((log) => log.action).sort()).toEqual(["create", "delete", "update"]);
    });
  });

  it("tarif yang dipakai bulan yang sudah diakhiri tidak bisa diubah atau dihapus", async () => {
    await inRollback(async (tx) => {
      const boss = await contextFor(tx, SUPER_EMAIL);
      await addPayRate(tx, boss, rate("2027-04-10"));
      await addPayRate(tx, boss, rate("2027-06-01", "7000"));
      await tx.period.create({
        data: { month: new Date("2027-05-01T00:00:00.000Z"), status: "closed" },
      });
      await expect(deletePayRate(tx, boss, "2027-04-10")).rejects.toMatchObject({
        code: "PAY_RATE_LOCKED",
      });
      await expect(
        updatePayRate(tx, boss, { ...rate("2027-04-10", "1"), originalFrom: "2027-04-10" }),
      ).rejects.toMatchObject({ code: "PAY_RATE_LOCKED" });
      // Tarif mulai Juni tidak menyentuh Mei yang diakhiri, jadi tetap bisa diubah.
      await updatePayRate(tx, boss, { ...rate("2027-06-01", "7500"), originalFrom: "2027-06-01" });
    });
  });

  it("tanggal baru tidak boleh bentrok dengan tarif lain", async () => {
    await inRollback(async (tx) => {
      const boss = await contextFor(tx, SUPER_EMAIL);
      await addPayRate(tx, boss, rate("2027-07-01"));
      await addPayRate(tx, boss, rate("2027-08-01"));
      await expect(
        updatePayRate(tx, boss, { ...rate("2027-08-01"), originalFrom: "2027-07-01" }),
      ).rejects.toMatchObject({ code: "PAY_RATE_DATE_TAKEN" });
    });
  });
});
