import { describe, expect, it } from "vitest";

import { correctionText } from "@/lib/count-status";

describe("correctionText", () => {
  // 06.40 UTC = 13.40 WIB.
  const at = "2026-12-13T06:40:00.000Z";

  it("menyebut siapa, jam, dan alasan koreksi pada hari yang sama", () => {
    expect(
      correctionText({ by: "Fasya", at, reason: "Salah hitung", times: 1 }, "2026-12-13"),
    ).toBe("Dikoreksi Fasya, pukul 13.40 · Salah hitung");
  });

  it("menyebut tanggal bila koreksinya di hari lain, dan jumlah koreksi bila lebih dari sekali", () => {
    expect(correctionText({ by: "Ninuk", at, reason: null, times: 2 }, "2026-12-12")).toBe(
      "Dikoreksi 2 kali, terakhir oleh Ninuk, 13 Desember 2026 pukul 13.40",
    );
  });
});
