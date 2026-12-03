import { describe, expect, it } from "vitest";

import { describeAudit, isRoutineAudit, type AuditLookups } from "@/features/audit/lib/describe";

const lookups: AuditLookups = {
  items: new Map([
    [1, { name: "Gula pasir", unit: "kg" }],
    [2, { name: "Cup 12", unit: "pcs" }],
  ]),
  warehouses: new Map([
    [1, "Pusat"],
    [2, "Tostii"],
  ]),
  categories: new Map([[3, "Bahan"]]),
  users: new Map([[5, "Admin Tostii"]]),
};

describe("describeAudit", () => {
  it("menulis rekap stok sebagai kalimat dengan nama barang", () => {
    const text = describeAudit(
      {
        tableName: "count_sessions",
        recordId: "9",
        action: "create",
        oldValues: null,
        newValues: {
          date: "2026-11-20",
          warehouse_id: 2,
          no_change: false,
          entries: [{ item_id: 1, physical_quantity: "3" }],
        },
      },
      lookups,
    );
    expect(text.title).toBe("Mengirim rekap stok Tostii, 20 November 2026");
    expect(text.details).toEqual([{ label: "Gula pasir", value: "3 kg" }]);
  });

  it("menulis permintaan stok dan persetujuannya", () => {
    const created = describeAudit(
      {
        tableName: "stock_requests",
        recordId: "4",
        action: "create",
        warehouseId: 2,
        oldValues: null,
        newValues: { status: "pending", items: [{ item_id: 1, quantity: "10" }] },
      },
      lookups,
    );
    expect(created.title).toBe("Meminta barang dari Gudang Pusat untuk Tostii");
    expect(created.details).toEqual([{ label: "Gula pasir", value: "10 kg" }]);

    const approved = describeAudit(
      {
        tableName: "stock_requests",
        recordId: "4",
        action: "update",
        warehouseId: 2,
        oldValues: { status: "pending" },
        newValues: {
          status: "approved",
          shipment_id: 7,
          items: [
            { item_id: 1, quantity: "10", approved_quantity: "6" },
            { item_id: 2, quantity: "50", approved_quantity: "0" },
          ],
        },
      },
      lookups,
    );
    expect(approved.title).toBe("Menyetujui permintaan stok Tostii");
    expect(approved.details).toEqual([
      { label: "Gula pasir", value: "6 kg dari 10 kg" },
      { label: "Cup 12", value: "Tidak dikirim (diminta 50 pcs)" },
    ]);
  });

  it("menulis koreksi sebagai angka lama ke baru", () => {
    const text = describeAudit(
      {
        tableName: "stock_counts",
        recordId: "2:2026-11-20",
        action: "update",
        oldValues: { entries: [{ item_id: 1, physical_quantity: "4" }] },
        newValues: { entries: [{ item_id: 1, physical_quantity: "2" }] },
      },
      lookups,
    );
    expect(text.title).toBe("Mengoreksi rekap stok Tostii, 20 November 2026");
    expect(text.details[0]).toEqual({ label: "Gula pasir", value: "4 kg → 2 kg" });
  });

  it("menyebut stok awal dan memotong daftar panjang", () => {
    const entries = Array.from({ length: 10 }, () => ({ item_id: 2, physical_quantity: "5" }));
    const text = describeAudit(
      {
        tableName: "count_sessions",
        recordId: "1",
        action: "create",
        oldValues: null,
        newValues: { type: "opening", warehouse_id: 1, entries },
      },
      lookups,
    );
    expect(text.title).toBe("Mengatur stok awal Pusat");
    expect(text.details).toHaveLength(8);
    expect(text.more).toBe(2);
  });
});

describe("isRoutineAudit", () => {
  it("menyembunyikan ganti kata sandi sendiri, tidak yang diatur ulang Super Admin", () => {
    const base = {
      tableName: "users",
      action: "update" as const,
      oldValues: null,
      newValues: {},
    };
    expect(isRoutineAudit({ ...base, recordId: "5", changedById: 5 })).toBe(true);
    expect(isRoutineAudit({ ...base, recordId: "5", changedById: 1 })).toBe(false);
  });
});
