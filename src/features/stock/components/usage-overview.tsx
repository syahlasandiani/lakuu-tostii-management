import Link from "next/link";
import { ChevronRight, Download, Lock, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { ItemIcon } from "@/components/shared/item-icon";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { MonthForm } from "@/components/shared/month-form";
import { PagedTable } from "@/components/shared/paged-table";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { Select } from "@/components/shared/select";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import {
  formatDateKey,
  formatDayMonthKey,
  formatQuantity,
  formatRupiah,
  formatUnit,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { CloseMonthButton } from "@/features/stock/components/close-month-button";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import {
  getStockCard,
  getStockCardSummary,
  type StockCard,
  type StockCardSummaryRow,
} from "@/server/dto/stock-card";
import { isMonthClosed } from "@/server/services/periods";
import { monthFromParam, toDbDate, todayKey, type DateKey } from "@/server/time";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const qty = (value: string, unit: string) => formatQuantity(Number(value), formatUnit(unit));
// Angka nol ditulis "–" supaya mutasi yang benar-benar ada lebih mudah terlihat.
const qtyOrDash = (value: string | null, unit: string) =>
  value === null || Number(value) === 0 ? "–" : qty(value, unit);

// Menu Pemakaian (submenu Stok), berbentuk kartu stok: pergerakan barang di satu gudang dalam satu
// bulan. Tanpa barang terpilih: ringkasan semua barang (stok awal, masuk, keluar, stok akhir).
// Dengan barang terpilih: setiap mutasi berurutan (pembelian, kiriman, pemakaian dari rekap,
// penyesuaian) dengan stok sesudahnya dan tautan ke dokumen asalnya. Akhiri bulan juga di sini.
export async function UsageOverview({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePageUser("super_admin");
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const today = todayKey();

  const warehouses = await db.warehouse.findMany({
    select: { id: true, name: true, type: true },
    orderBy: [{ type: "asc" }, { id: "asc" }],
  });
  const active = warehouses.find((item) => String(item.id) === text("warehouse")) ?? warehouses[0];
  const period = monthFromParam(text("month"));
  // Bulan berjalan dihitung sampai hari ini.
  const to = (period.to < today ? period.to : today) as DateKey;
  const from = period.from as DateKey;

  if (!active) {
    return (
      <>
        <PageHeader title="Stok" />
        <SectionTabs section="stock" />
        <p className="text-sm text-muted-foreground">Belum ada gudang.</p>
      </>
    );
  }

  const summary = await getStockCardSummary(db, user, active.id, from, to);
  const itemId = Number(text("item"));
  const selected = summary.find((row) => row.itemId === itemId) ?? null;
  const card = selected ? await getStockCard(db, user, active.id, selected.itemId, from, to) : null;
  // Akhiri bulan mengunci data stok bulan itu; tombolnya muncul mulai hari terakhir bulan.
  const monthClosed = await isMonthClosed(db, from);
  const canClose = !monthClosed && today >= period.to;
  // Opname Pusat bulanan: diperingatkan di Akhiri bulan bila bulan itu belum diopname.
  const stocktakeDone = canClose
    ? (await db.countSession.count({
        where: {
          type: "stocktake",
          date: {
            gte: toDbDate(period.from),
            lte: toDbDate(period.to),
          },
        },
      })) > 0
    : true;

  const query = (extra: Record<string, string>) =>
    new URLSearchParams({ warehouse: String(active.id), month: period.month, ...extra });
  const exportHref = `/api/export?${new URLSearchParams({
    type: "usage",
    warehouse: String(active.id),
    month: period.month,
    ...(selected ? { item: String(selected.itemId) } : {}),
  })}`;

  // Pilihan barang di bagian atas kartu, sama seperti filter barang di halaman lain.
  const itemFilter = (
    <AutoSubmitForm action="/super/stock/usage" className="w-full sm:w-80">
      <input type="hidden" name="warehouse" value={active.id} />
      <input type="hidden" name="month" value={period.month} />
      <Select
        name="item"
        aria-label="Pilih barang"
        defaultValue={selected ? String(selected.itemId) : ""}
      >
        <option value="">Semua barang</option>
        {summary.map((row) => (
          <option key={row.itemId} value={row.itemId}>
            {row.name} ({row.code})
          </option>
        ))}
      </Select>
    </AutoSubmitForm>
  );

  return (
    <>
      <PageHeader title="Stok">
        <a
          href={exportHref}
          aria-label={`Unduh Excel pemakaian ${active.name} ${period.label}`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <Download className="size-4" aria-hidden />
          Unduh Excel
        </a>
      </PageHeader>
      <SectionTabs section="stock" />

      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih gudang"
            active={String(active.id)}
            items={warehouses.map((item) => ({
              key: String(item.id),
              label: item.name,
              href: `/super/stock/usage?${new URLSearchParams({ warehouse: String(item.id), month: period.month, ...(selected ? { item: String(selected.itemId) } : {}) })}`,
              icon: item.type === "central" ? WarehouseIcon : Store,
            }))}
          />
        }
        end={
          <>
            <MonthForm
              action="/super/stock/usage"
              month={period.month}
              hidden={{
                warehouse: String(active.id),
                ...(selected ? { item: String(selected.itemId) } : {}),
              }}
            />
            {monthClosed ? (
              <p className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-surface px-fib-2 text-sm text-muted-foreground">
                <Lock className="size-4" aria-hidden />
                {period.label} sudah diakhiri
              </p>
            ) : canClose ? (
              <CloseMonthButton
                month={period.month}
                label={period.label}
                stocktakeDone={stocktakeDone}
              />
            ) : null}
          </>
        }
      />

      {card ? null : (
        <UsageValueStrip rows={summary} periodLabel={period.label} from={from} to={to} />
      )}

      {card ? (
        <StockCardLedger card={card} periodLabel={period.label} filter={itemFilter} />
      ) : (
        <StockCardSummary
          rows={summary}
          from={from}
          to={to}
          filter={itemFilter}
          itemHref={(id) => `/super/stock/usage?${query({ item: String(id) })}`}
        />
      )}
    </>
  );
}

const rupiahOrDash = (value: string | null) =>
  value === null ? "–" : Number(value) === 0 ? "–" : formatRupiah(Number(value));

// Nilai rupiah gudang ini sebulan menurut harga rata-rata tertimbang (Tahap 2 #9).
// Urutannya bisa dicek: stok awal bulan + masuk − pemakaian − keluar lainnya ≈ stok akhir. Hanya
// "kira-kira" karena stok awal bulan dinilai dengan harga rata-rata hari sebelumnya, sisanya dengan
// harga rata-rata akhir rentang.
function UsageValueStrip({
  rows,
  periodLabel,
  from,
  to,
}: {
  rows: StockCardSummaryRow[];
  periodLabel: string;
  from: DateKey;
  to: DateKey;
}) {
  const sum = (pick: (row: StockCardSummaryRow) => string | null) =>
    rows.reduce((total, row) => total + Number(pick(row) ?? 0), 0);
  const unpriced = rows.filter((row) => row.closingValue === null && Number(row.closing) !== 0);
  const usage = sum((row) => row.usageValue);
  const waste = sum((row) => row.wasteValue);
  return (
    <SummaryStrip
      label={`Nilai persediaan ${periodLabel}`}
      items={[
        {
          label: `Stok ${formatDayMonthKey(from)}`,
          value: formatRupiah(sum((row) => row.openingValue)),
        },
        { label: "Masuk", value: formatRupiah(sum((row) => row.inValue)) },
        { label: "Pemakaian", value: formatRupiah(usage) },
        {
          label: "Keluar lainnya",
          value: formatRupiah(sum((row) => row.outValue) - usage),
          note: waste > 0 ? `${formatRupiah(waste)} terbuang` : undefined,
        },
        {
          label: `Stok ${formatDayMonthKey(to)}`,
          value: formatRupiah(sum((row) => row.closingValue)),
          note: unpriced.length > 0 ? `${unpriced.length} barang belum punya harga` : undefined,
        },
      ]}
    />
  );
}

function StockCardSummary({
  rows,
  from,
  to,
  filter,
  itemHref,
}: {
  rows: StockCardSummaryRow[];
  from: DateKey;
  to: DateKey;
  filter: React.ReactNode;
  itemHref: (itemId: number) => string;
}) {
  return (
    <SectionCard>
      {filter}
      <PagedTable
        className="w-full table-fixed border-collapse"
        noun="barang"
        head={
          <>
            <colgroup>
              {[29, 12, 12, 12, 12, 14, 9].map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={headCell}>
                  Barang
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Stok {formatDayMonthKey(from)}
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Masuk
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Keluar
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Stok {formatDayMonthKey(to)}
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Nilai pemakaian
                </th>
                <th scope="col" className={headCell}>
                  <span className="sr-only">Rincian</span>
                </th>
              </tr>
            </thead>
          </>
        }
        rows={rows.map((row) => (
          <tr key={row.itemId} className="relative border-b transition-colors hover:bg-surface/60">
            <th scope="row" className={cn(bodyCell, "text-left font-normal")}>
              <span className="flex items-center gap-fib-2">
                <ItemIcon category={row.category} />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {row.code} · {row.category}
                  </span>
                </span>
              </span>
            </th>
            <td className={cn(bodyCell, numberCell, "text-muted-foreground")}>
              {qty(row.opening, row.unit)}
            </td>
            <td className={cn(bodyCell, numberCell)}>{qtyOrDash(row.in, row.unit)}</td>
            <td className={cn(bodyCell, numberCell)}>{qtyOrDash(row.out, row.unit)}</td>
            <td className={cn(bodyCell, numberCell, "font-medium")}>
              {qty(row.closing, row.unit)}
            </td>
            <td className={cn(bodyCell, numberCell)}>
              {rupiahOrDash(row.usageValue)}
              {Number(row.usage) !== 0 ? (
                <span className="block text-xs text-muted-foreground">
                  {qty(row.usage, row.unit)} dipakai
                </span>
              ) : null}
            </td>
            <td className={cn(bodyCell, "text-right")}>
              {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
              <Link
                href={itemHref(row.itemId)}
                aria-label={`Rincian pemakaian ${row.name}`}
                className="inline-flex items-center gap-0.5 text-sm font-medium text-primary after:absolute after:inset-0"
              >
                Rincian
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </td>
          </tr>
        ))}
      />
    </SectionCard>
  );
}

function StockCardLedger({
  card,
  periodLabel,
  filter,
}: {
  card: StockCard;
  periodLabel: string;
  filter: React.ReactNode;
}) {
  const unit = card.item.unit;
  return (
    <>
      <SummaryStrip
        label={`Ringkasan pemakaian ${card.item.name} ${periodLabel}`}
        items={[
          { label: `Stok ${formatDayMonthKey(card.from)}`, value: qty(card.opening, unit) },
          { label: "Masuk", value: qtyOrDash(card.in, unit) },
          { label: "Keluar", value: qtyOrDash(card.out, unit) },
          { label: `Stok ${formatDayMonthKey(card.to)}`, value: qty(card.closing, unit) },
        ]}
      />
      <SectionCard>
        {filter}
        {card.entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Tidak ada barang masuk atau keluar pada {periodLabel}. Stok tetap{" "}
            {qty(card.closing, unit)}.
          </p>
        ) : null}

        <div className={cn(card.entries.length === 0 && "hidden")}>
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              {[16, 42, 14, 14, 14].map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={headCell}>
                  Tanggal
                </th>
                <th scope="col" className={headCell}>
                  Keterangan
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Masuk
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Keluar
                </th>
                <th scope="col" className={cn(headCell, numberCell)}>
                  Stok
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className={cn(bodyCell, "whitespace-nowrap text-muted-foreground")}>
                  {formatDateKey(card.from)}
                </td>
                <td className={cn(bodyCell, "text-muted-foreground")}>
                  Sisa dari bulan sebelumnya
                </td>
                <td className={cn(bodyCell, numberCell)} />
                <td className={cn(bodyCell, numberCell)} />
                <td className={cn(bodyCell, numberCell, "text-muted-foreground")}>
                  {qty(card.opening, unit)}
                </td>
              </tr>
              {card.entries.map((entry) => (
                <tr key={entry.id} className="border-b last:border-0">
                  <td className={cn(bodyCell, "whitespace-nowrap")}>{formatDateKey(entry.date)}</td>
                  <td className={bodyCell}>
                    <span className="block truncate">{entry.label}</span>
                    {entry.reference || entry.href ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {entry.href ? (
                          <Link
                            href={entry.href}
                            className="font-medium text-primary hover:underline"
                          >
                            {entry.reference ?? "Buka dokumen"}
                          </Link>
                        ) : (
                          entry.reference
                        )}
                      </span>
                    ) : null}
                  </td>
                  <td className={cn(bodyCell, numberCell)}>{qtyOrDash(entry.in, unit)}</td>
                  <td className={cn(bodyCell, numberCell)}>{qtyOrDash(entry.out, unit)}</td>
                  <td className={cn(bodyCell, numberCell, "font-medium")}>
                    {qty(entry.balance, unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}

export function UsageOverviewSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      <div className="h-11 w-56 rounded-lg bg-black/5" />
      <div className="h-24 rounded-xl bg-black/5" />
      <div className="h-96 rounded-xl bg-black/5" />
    </div>
  );
}
