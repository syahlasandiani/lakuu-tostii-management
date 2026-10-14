import { describe, expect, it } from "vitest";

import { BusinessError } from "@/server/errors";
import { addPrice, getPriceOn } from "@/server/services/prices";
import { contextFor, inRollback, SUPER_EMAIL } from "../support/db";

// Kasus uji wajib 6: harga baru berlaku 16 Okt; laporan 15 Okt tetap memakai harga lama.
describe("kasus uji 6: harga bertanggal", () => {
  it("memakai harga yang berlaku pada tanggal itu", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const telur = await tx.item.findUniqueOrThrow({ where: { code: "BHN-003" } });
      await addPrice(tx, user, {
        itemId: telur.id,
        pricePerUnit: "2200",
        effectiveFrom: "2026-10-16",
      });

      expect((await getPriceOn(tx, telur.id, "2026-10-15"))?.pricePerUnit.toString()).toBe("2000");
      expect((await getPriceOn(tx, telur.id, "2026-10-16"))?.pricePerUnit.toString()).toBe("2200");
      expect(await tx.itemPrice.count({ where: { itemId: telur.id } })).toBe(2);
    });
  });

  it("menolak harga bertanggal di bulan yang sudah ditutup", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const gula = await tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } });
      await tx.period.create({
        data: { month: new Date("2026-09-01T00:00:00.000Z"), status: "closed" },
      });
      await expect(
        addPrice(tx, user, { itemId: gula.id, pricePerUnit: "18000", effectiveFrom: "2026-09-20" }),
      ).rejects.toMatchObject({ code: "PRICE_MONTH_CLOSED" });
    });
  });

  it("menolak dua harga pada tanggal berlaku yang sama", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const gula = await tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } });
      await expect(
        addPrice(tx, user, { itemId: gula.id, pricePerUnit: "18000", effectiveFrom: "2026-10-01" }),
      ).rejects.toBeInstanceOf(BusinessError);
    });
  });
});
