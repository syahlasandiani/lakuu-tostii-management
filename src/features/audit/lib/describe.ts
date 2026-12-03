import {
  formatDateKey,
  formatMonth,
  formatPrice,
  formatQuantity,
  formatRupiah,
  formatUnit,
} from "@/lib/format";

// Riwayat Aktivitas untuk orang awam: setiap log diubah menjadi satu kalimat ("Mengirim rekap stok
// Tostii, 20 November 2026") dan beberapa baris rincian (nama barang dan jumlahnya), bukan JSON.
// Isi log memakai kunci snake_case (lihat server/audit.ts).

export type AuditLookups = {
  items: Map<number, { name: string; unit: string }>;
  warehouses: Map<number, string>;
  categories: Map<number, string>;
  users: Map<number, string>;
};

export type AuditRowInput = {
  tableName: string;
  recordId: string;
  action: "create" | "update" | "delete";
  oldValues: unknown;
  newValues: unknown;
  // Outlet yang bersangkutan (lihat server/audit.ts); dipakai untuk permintaan stok.
  warehouseId?: number | null;
};

export type AuditDetail = { label: string; value: string };

export type AuditDescription = {
  title: string;
  details: AuditDetail[];
  // Jumlah baris rincian yang tidak ditampilkan supaya daftar tetap pendek.
  more: number;
};

type Values = Record<string, unknown>;

const MAX_DETAILS = 8;

const asValues = (value: unknown): Values =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Values) : {};
const asList = (value: unknown): Values[] => (Array.isArray(value) ? value.map(asValues) : []);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (value === null || value === undefined ? NaN : Number(value));

export function describeAudit(row: AuditRowInput, lookups: AuditLookups): AuditDescription {
  const oldValues = asValues(row.oldValues);
  const newValues = asValues(row.newValues);
  const recordId = Number(row.recordId);

  const warehouse = (id: unknown) => lookups.warehouses.get(num(id)) ?? "gudang";
  const itemName = (id: unknown) => lookups.items.get(num(id))?.name ?? `Barang #${String(id)}`;
  const amount = (id: unknown, quantity: unknown) => {
    const unit = lookups.items.get(num(id))?.unit;
    const value = num(quantity);
    if (Number.isNaN(value)) return "Kosong";
    return formatQuantity(value, unit ? formatUnit(unit) : undefined);
  };
  const date = (value: unknown) => (text(value) ? formatDateKey(text(value)) : "");
  const withDate = (sentence: string, value: unknown) =>
    date(value) ? `${sentence}, ${date(value)}` : sentence;

  const result = (title: string, details: AuditDetail[] = []): AuditDescription => ({
    title,
    details: details.slice(0, MAX_DETAILS),
    more: Math.max(0, details.length - MAX_DETAILS),
  });
  // Satu baris per barang: "Gula pasir: 3 kg".
  const itemLines = (
    entries: Values[],
    quantityKey: string,
    extra?: (entry: Values) => string,
  ): AuditDetail[] =>
    entries.map((entry) => ({
      label: itemName(entry.item_id),
      value: amount(entry.item_id, entry[quantityKey]) + (extra ? extra(entry) : ""),
    }));

  switch (row.tableName) {
    case "count_sessions": {
      if (row.action === "delete") {
        return result(
          withDate(`Membatalkan libur ${warehouse(oldValues.warehouse_id)}`, oldValues.date),
        );
      }
      if (newValues.type === "opening") {
        return result(
          `Mengatur stok awal ${warehouse(newValues.warehouse_id)}`,
          itemLines(asList(newValues.entries), "physical_quantity"),
        );
      }
      if (newValues.status === "holiday") {
        return result(
          withDate(`Menandai ${warehouse(newValues.warehouse_id)} libur`, newValues.date),
        );
      }
      const title = withDate(
        `Mengirim rekap stok ${warehouse(newValues.warehouse_id)}`,
        newValues.date,
      );
      if (newValues.no_change === true) return result(`${title} tanpa perubahan`);
      return result(title, itemLines(asList(newValues.entries), "physical_quantity"));
    }

    case "stock_counts": {
      const [warehouseId, day] = row.recordId.split(":");
      const before = new Map(
        asList(oldValues.entries).map((entry) => [num(entry.item_id), entry.physical_quantity]),
      );
      return result(
        withDate(`Mengoreksi rekap stok ${warehouse(warehouseId)}`, day),
        asList(newValues.entries).map((entry) => ({
          label: itemName(entry.item_id),
          value: `${amount(entry.item_id, before.get(num(entry.item_id)))} → ${amount(entry.item_id, entry.physical_quantity)}`,
        })),
      );
    }

    case "items": {
      const name = text(newValues.name) || text(oldValues.name) || itemName(recordId);
      if (row.action === "create") {
        return result(`Menambah barang ${name}`, [
          { label: "Kode", value: text(newValues.code) },
          { label: "Kategori", value: lookups.categories.get(num(newValues.category_id)) ?? "-" },
          { label: "Satuan", value: formatUnit(text(newValues.unit)) },
        ]);
      }
      if (row.action === "delete") return result(`Menghapus barang ${name}`);
      if ("status" in newValues) {
        return result(
          `${newValues.status === "inactive" ? "Menonaktifkan" : "Mengaktifkan"} barang ${itemName(recordId)}`,
        );
      }
      const fields: [string, string, (value: unknown) => string][] = [
        ["code", "Kode", text],
        ["name", "Nama", text],
        ["category_id", "Kategori", (value) => lookups.categories.get(num(value)) ?? "-"],
        ["unit", "Satuan", (value) => formatUnit(text(value))],
      ];
      return result(
        `Mengubah data barang ${name}`,
        fields
          .filter(([key]) => oldValues[key] !== newValues[key])
          .map(([key, label, show]) => ({
            label,
            value: `${show(oldValues[key])} → ${show(newValues[key])}`,
          })),
      );
    }

    case "item_prices": {
      const unit = lookups.items.get(num(newValues.item_id))?.unit;
      return result(`Mengatur harga ${itemName(newValues.item_id)}`, [
        {
          label: "Harga",
          value: `${formatPrice(num(newValues.price_per_unit))}${unit ? ` per ${formatUnit(unit)}` : ""}`,
        },
        { label: "Berlaku mulai", value: date(newValues.effective_from) },
      ]);
    }

    case "warehouse_items": {
      const before = new Map(
        asList(oldValues.warehouses).map((entry) => [num(entry.warehouse_id), entry.min_stock]),
      );
      const after = new Map(
        asList(newValues.warehouses).map((entry) => [num(entry.warehouse_id), entry.min_stock]),
      );
      const ids = [...new Set([...before.keys(), ...after.keys()])];
      return result(
        `Mengatur gudang untuk ${itemName(recordId)}`,
        ids.flatMap((id) => {
          if (!after.has(id)) return [{ label: warehouse(id), value: "Dicabut" }];
          const minimum = `Minimum ${amount(recordId, after.get(id))}`;
          if (!before.has(id)) return [{ label: warehouse(id), value: `Didaftarkan · ${minimum}` }];
          if (num(before.get(id)) === num(after.get(id))) return [];
          return [
            {
              label: warehouse(id),
              value: `${amount(recordId, before.get(id))} → ${amount(recordId, after.get(id))} minimum`,
            },
          ];
        }),
      );
    }

    case "categories":
      if (row.action === "update") {
        return result(
          `Mengganti nama kategori ${text(oldValues.name)} menjadi ${text(newValues.name)}`,
        );
      }
      return result(
        `${row.action === "delete" ? "Menghapus" : "Menambah"} kategori ${text(newValues.name) || text(oldValues.name)}`,
      );

    case "shipments": {
      if (row.action === "create") {
        return result(
          withDate(`Mengirim barang ke ${warehouse(newValues.to_warehouse_id)}`, newValues.date),
          itemLines(asList(newValues.items), "quantity"),
        );
      }
      if (row.action === "delete") {
        return result(
          withDate(
            `Membatalkan kiriman ke ${warehouse(oldValues.to_warehouse_id)}`,
            oldValues.date,
          ),
          itemLines(asList(oldValues.items), "quantity"),
        );
      }
      if (newValues.status === "received") {
        return result(
          withDate("Menerima kiriman", newValues.stock_date),
          asList(newValues.items).map((entry) => {
            const short = num(entry.received_quantity) < num(entry.quantity);
            return {
              label: itemName(entry.item_id),
              value: short
                ? `${amount(entry.item_id, entry.received_quantity)} dari ${amount(entry.item_id, entry.quantity)}`
                : amount(entry.item_id, entry.received_quantity),
            };
          }),
        );
      }
      if ("shortfall_action" in newValues) {
        return result("Memutuskan selisih kiriman", [
          {
            label: itemName(newValues.item_id),
            value: `Kurang ${amount(newValues.item_id, newValues.shortfall)}`,
          },
        ]);
      }
      return result(
        withDate(`Mengubah kiriman ke ${warehouse(newValues.to_warehouse_id)}`, newValues.date),
        itemLines(asList(newValues.items), "quantity"),
      );
    }

    case "stock_requests": {
      const outlet = warehouse(row.warehouseId);
      if (row.action === "create") {
        return result(
          `Meminta barang dari Gudang Pusat untuk ${outlet}`,
          itemLines(asList(newValues.items), "quantity"),
        );
      }
      if (newValues.status === "approved") {
        return result(
          `Menyetujui permintaan stok ${outlet}`,
          asList(newValues.items).map((entry) => {
            const sent = num(entry.approved_quantity);
            const asked = num(entry.quantity);
            return {
              label: itemName(entry.item_id),
              value:
                sent === 0
                  ? `Tidak dikirim (diminta ${amount(entry.item_id, entry.quantity)})`
                  : sent === asked
                    ? amount(entry.item_id, entry.approved_quantity)
                    : `${amount(entry.item_id, entry.approved_quantity)} dari ${amount(entry.item_id, entry.quantity)}`,
            };
          }),
        );
      }
      if (newValues.status === "rejected") return result(`Menolak permintaan stok ${outlet}`);
      if (newValues.status === "cancelled") return result(`Membatalkan permintaan stok ${outlet}`);
      return result(`Permintaan stok ${outlet} kembali menunggu keputusan`);
    }

    case "purchases": {
      const values = row.action === "delete" ? oldValues : newValues;
      const verb = { create: "Mencatat", update: "Mengubah", delete: "Menghapus" }[row.action];
      const total = asList(values.receipts).reduce(
        (sum, receipt) => sum + (num(receipt.amount) || 0),
        0,
      );
      return result(withDate(`${verb} pembelian`, values.date), [
        ...(total > 0 ? [{ label: "Total nota", value: formatRupiah(total) }] : []),
        ...itemLines(asList(values.items), "quantity", (entry) =>
          entry.warehouse_id ? ` · ${warehouse(entry.warehouse_id)}` : "",
        ),
      ]);
    }

    case "periods":
      return result(
        `Mengakhiri bulan ${/^\d{4}-\d{2}$/.test(row.recordId) ? formatMonth(row.recordId) : row.recordId}`,
      );

    case "users": {
      const name =
        text(newValues.name) || text(oldValues.name) || lookups.users.get(recordId) || "akun";
      if (row.action === "create") {
        return result(`Membuat akun ${name}`, [
          { label: "Email", value: text(newValues.email) },
          { label: "Outlet", value: warehouse(newValues.warehouse_id) },
        ]);
      }
      if (row.action === "delete") return result(`Menghapus akun ${name}`);
      if (newValues.is_active === false) return result(`Menonaktifkan akun ${name}`);
      if ("name" in newValues || "warehouse_id" in newValues) {
        return result(`Mengubah akun ${name}`, [
          ...(oldValues.name !== newValues.name
            ? [{ label: "Nama", value: `${text(oldValues.name)} → ${text(newValues.name)}` }]
            : []),
          ...(num(oldValues.warehouse_id) !== num(newValues.warehouse_id)
            ? [
                {
                  label: "Outlet",
                  value: `${warehouse(oldValues.warehouse_id)} → ${warehouse(newValues.warehouse_id)}`,
                },
              ]
            : []),
        ]);
      }
      // Kunci berisi "password" dibuang saat log ditulis, jadi isi kosong berarti kata sandi.
      return result(`Mengatur ulang kata sandi akun ${name}`);
    }

    default:
      return result(`Mengubah data ${row.tableName.replaceAll("_", " ")}`);
  }
}

// Ganti kata sandi oleh pemilik akun sendiri tidak penting bagi pemilik usaha, jadi disembunyikan
// dari daftar (lognya tetap tersimpan).
export function isRoutineAudit(row: AuditRowInput & { changedById: number | null }) {
  return (
    row.tableName === "users" &&
    row.action === "update" &&
    row.changedById !== null &&
    String(row.changedById) === row.recordId &&
    Object.keys(asValues(row.newValues)).length === 0
  );
}
