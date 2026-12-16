import { Layers, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { MonthForm } from "@/components/shared/month-form";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { WasteForm } from "@/features/waste/components/waste-form";
import { WasteList } from "@/features/waste/components/waste-list";
import { formatRupiah } from "@/lib/format";
import { wasteReasonLabel } from "@/lib/waste";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getWasteFormOptions, getWasteStock, listWaste } from "@/server/services/waste-queries";
import { monthFromParam, todayKey, type DateKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

// Menu Stok › Waste (keputusan 3 Desember 2026): semua catatan waste per bulan, per lokasi atau
// semua lokasi, dengan jumlah dan nilai per kategori. Super Admin juga mencatat waste di sini,
// termasuk untuk Gudang Pusat.
export async function SuperWaste({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const today = todayKey();
  const period = monthFromParam(text("month"));
  const to = (period.to < today ? period.to : today) as DateKey;

  const locations = await getWasteFormOptions(db, user);
  const active = locations.find((entry) => String(entry.id) === text("warehouse")) ?? null;
  const formLocations = active
    ? [active, ...locations.filter((entry) => entry !== active)]
    : locations;
  const rows = await listWaste(db, user, {
    warehouseId: active?.id,
    from: period.from as DateKey,
    to,
  });

  // Ringkasan per kategori dari catatan yang tidak dibatalkan.
  const live = rows.filter((row) => row.cancellation === null);
  const byReason = Object.entries(wasteReasonLabel)
    .map(([reason, label]) => {
      const matched = live.filter((row) => row.reason === reason);
      const value = matched.reduce((sum, row) => sum + Number(row.value ?? 0), 0);
      return { label, count: matched.length, value };
    })
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.value - a.value);
  // Kartu ringkasan muat empat kotak: total, lalu tiga kategori. Bila lebih, dua kategori terbesar
  // tampil sendiri dan sisanya digabung, supaya tidak ada kategori yang hilang dari ringkasan.
  const shown = byReason.length <= 3 ? byReason : byReason.slice(0, 2);
  const rest = byReason.slice(shown.length);
  const reasonItems = [
    ...shown.map((entry) => ({
      label: entry.label,
      value: formatRupiah(entry.value),
      note: `${entry.count} kejadian`,
    })),
    ...(rest.length > 0
      ? [
          {
            label: "Kategori lain",
            value: formatRupiah(rest.reduce((sum, entry) => sum + entry.value, 0)),
            note: `${rest.map((entry) => entry.label).join(", ")} · ${rest.reduce((sum, entry) => sum + entry.count, 0)} kejadian`,
          },
        ]
      : []),
  ];
  const initialStock = formLocations[0]
    ? await getWasteStock(db, user, formLocations[0].id, today)
    : {};
  const total = live.reduce((sum, row) => sum + Number(row.value ?? 0), 0);
  const href = (warehouse: string) =>
    `/super/stock/waste?${new URLSearchParams({ ...(warehouse ? { warehouse } : {}), month: period.month })}`;

  return (
    <>
      <PageHeader title="Rekap Stok" />
      <SectionTabs section="recap" />
      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih lokasi"
            active={active ? String(active.id) : "all"}
            items={[
              { key: "all", label: "Semua", href: href(""), icon: Layers },
              ...locations.map((entry) => ({
                key: String(entry.id),
                label: entry.name,
                href: href(String(entry.id)),
                icon: entry.central ? WarehouseIcon : Store,
              })),
            ]}
          />
        }
        end={
          <MonthForm
            action="/super/stock/waste"
            month={period.month}
            hidden={active ? { warehouse: String(active.id) } : {}}
          />
        }
      />
      <SummaryStrip
        label="Ringkasan barang terbuang"
        items={[
          {
            label: `Barang terbuang ${period.label}`,
            value: formatRupiah(total),
            note: `${live.length} kejadian`,
          },
          ...reasonItems,
        ]}
      />
      <div id="waste-list" className="scroll-mt-fib-3">
        <WasteList
          title={`Daftar barang terbuang ${period.label}`}
          rows={rows}
          showLocation={!active}
          showValue
          canCancel={() => true}
        />
      </div>
      <WasteForm
        locations={formLocations}
        dates={null}
        today={today}
        initialStock={initialStock}
        listId="waste-list"
      />
    </>
  );
}
