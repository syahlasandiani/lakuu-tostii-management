import { describe, expect, it } from "vitest";

import { toBellItems } from "@/features/dashboard/lib/attention";
import type { AttentionItem } from "@/server/services/attention";

const cancelled = (id: number): AttentionItem => ({
  kind: "shipment_cancelled",
  shipmentId: id,
  number: `SJ-${id}`,
  reason: "Salah outlet tujuan",
});

describe("isi lonceng admin outlet", () => {
  it("kabar tidak ikut dihitung, dan kabar sejenis lebih dari satu digabung", () => {
    const { actions, news } = toBellItems([
      { kind: "own_late_report", date: "2026-12-12" },
      cancelled(1),
      cancelled(2),
      cancelled(3),
      { kind: "request_rejected", requestId: 7, number: "PM-7", reason: "Stok Pusat kosong" },
    ]);
    expect(actions.map((item) => item.key)).toEqual(["own-late"]);
    expect(news.map((item) => [item.title, item.href])).toEqual([
      ["Permintaan PM-7 ditolak", "/outlet/requests/7"],
      ["3 kiriman dibatalkan", "/outlet/shipments"],
    ]);
  });

  it("satu kabar tetap menunjuk rinciannya", () => {
    const { actions, news } = toBellItems([cancelled(4)]);
    expect(actions).toEqual([]);
    expect(news[0]).toMatchObject({ title: "Kiriman SJ-4 dibatalkan", href: "/outlet/shipments/4" });
  });
});
