import { describe, expect, it } from "vitest";

import {
  describeAudit,
  isRoutineAudit,
  shownReason,
  type AuditLookups,
} from "@/features/audit/lib/describe";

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
  it("menyebut nomor surat jalan pada log menerima kiriman", () => {
    const row = {
      tableName: "shipments",
      recordId: "2763",
      action: "update" as const,
      oldValues: { status: "in_transit" },
      newValues: { status: "received", stock_date: "2026-12-13", items: [] },
    };
    const withNumber = { ...lookups, shipments: new Map([["2763", "SJ-2612-2763"]]) };
    expect(describeAudit(row, withNumber).title).toBe(
      "Menerima kiriman SJ-2612-2763, 13 Desember 2026",
    );
    expect(describeAudit(row, lookups).title).toBe("Menerima kiriman, 13 Desember 2026");
  });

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

  it("menulis perubahan stok minimum dan target per gudang", () => {
    const text = describeAudit(
      {
        tableName: "warehouse_items",
        recordId: "1",
        action: "update",
        oldValues: { warehouses: [{ warehouse_id: 1, min_stock: "10" }] },
        newValues: { warehouses: [{ warehouse_id: 1, min_stock: "10", target_stock: "40" }] },
      },
      lookups,
    );
    expect(text.title).toBe("Mengatur gudang untuk Gula pasir");
    expect(text.details).toEqual([
      { label: "Pusat", value: "minimum 10 kg → minimum 10 kg · target 40 kg" },
    ]);
  });

  it("menulis opname Pusat dan koreksinya", () => {
    const created = describeAudit(
      {
        tableName: "count_sessions",
        recordId: "12",
        action: "create",
        warehouseId: 1,
        oldValues: null,
        newValues: {
          type: "stocktake",
          date: "2026-12-01",
          warehouse_id: 1,
          note: "Opname",
          entries: [
            { item_id: 1, physical_quantity: "37", expected: "40" },
            { item_id: 2, physical_quantity: "50", expected: "50" },
          ],
        },
      },
      lookups,
    );
    expect(created.title).toBe("Opname Pusat, 2 barang dihitung, 1 Desember 2026");
    expect(created.details).toEqual([{ label: "Gula pasir", value: "40 kg → 37 kg" }]);

    const corrected = describeAudit(
      {
        tableName: "stock_counts",
        recordId: "1:2026-12-01",
        action: "update",
        warehouseId: 1,
        oldValues: { entries: [{ item_id: 1, physical_quantity: "37" }] },
        newValues: { type: "stocktake", entries: [{ item_id: 1, physical_quantity: "35" }] },
      },
      lookups,
    );
    expect(corrected.title).toBe("Mengoreksi opname Pusat, 1 Desember 2026");
  });

  it("menulis pembatalan kiriman, baik log baru (status) maupun log lama (hapus)", () => {
    const items = [{ item_id: 1, quantity: "10" }];
    const cancelled = describeAudit(
      {
        tableName: "shipments",
        recordId: "7",
        action: "update",
        warehouseId: 2,
        oldValues: { status: "in_transit", date: "2026-12-01", to_warehouse_id: 2, items },
        newValues: { status: "cancelled" },
      },
      lookups,
    );
    expect(cancelled.title).toBe("Membatalkan kiriman ke Tostii, 1 Desember 2026");
    expect(cancelled.details).toEqual([{ label: "Gula pasir", value: "10 kg" }]);

    const legacy = describeAudit(
      {
        tableName: "shipments",
        recordId: "6",
        action: "delete",
        warehouseId: 2,
        oldValues: { date: "2026-11-20", to_warehouse_id: 2, items },
        newValues: null,
      },
      lookups,
    );
    expect(legacy.title).toBe("Membatalkan kiriman ke Tostii, 20 November 2026");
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
    expect(created.title).toBe("Membuat permintaan untuk Tostii");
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
      { ...lookups, requests: new Map([["4", "PS-2612-0004"]]) },
    );
    expect(approved.title).toBe("Menyetujui permintaan PS-2612-0004 dari Tostii");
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

describe("Riwayat Aktivitas tanpa pengulangan", () => {
  const count = {
    tableName: "count_sessions",
    recordId: "9",
    action: "create" as const,
    oldValues: null,
    newValues: { date: "2026-11-20", warehouse_id: 2, no_change: true },
  };

  it("tidak menulis tanggal lagi bila sama dengan tanggal log", () => {
    expect(describeAudit({ ...count, logDate: "2026-11-20" }, lookups).title).toBe(
      "Mengirim rekap stok Tostii tanpa perubahan",
    );
    // Rekap kemarin yang dikirim hari ini tetap menyebut tanggalnya.
    expect(describeAudit({ ...count, logDate: "2026-11-21" }, lookups).title).toBe(
      "Mengirim rekap stok Tostii, 20 November 2026 tanpa perubahan",
    );
  });

  it("menyebut penyimpanan tanda tangan penerima", () => {
    const text = describeAudit(
      {
        tableName: "shipments",
        recordId: "4",
        action: "update",
        oldValues: null,
        newValues: { receiverName: "Rina", signedAt: "2026-12-01T10:00:00.000Z" },
      },
      lookups,
    );
    expect(text.title).toBe("Menyimpan tanda tangan penerima");
    expect(text.details).toEqual([{ label: "Penerima", value: "Rina" }]);
  });

  it("menyembunyikan alasan yang diisi sistem", () => {
    expect(shownReason("Diterima outlet")).toBeNull();
    expect(shownReason("Akhiri bulan")).toBeNull();
    expect(shownReason(null)).toBeNull();
    expect(shownReason("Isian terlambat (H-1)")).toBe("Isian terlambat (H-1)");
    expect(shownReason("Kiriman dibatalkan: ban bocor")).toBe("Kiriman dibatalkan: ban bocor");
  });
});
