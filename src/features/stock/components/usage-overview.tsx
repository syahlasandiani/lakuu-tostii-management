import Link from "next/link";
import { ChevronRight, Download, Lock, Store, Warehouse as WarehouseIcon } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { ItemIcon } from "@/components/shared/item-icon";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { MonthForm } from "@/components/shared/month-form";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { Select } from "@/components/shared/select";
import { SummaryStrip } from "@/components/shared/summary-strip";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CloseMonthButton } from "@/features/stock/components/close-month-button";
import { WeeklyUsageTable } from "@/features/stock/components/weekly-usage";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import {
  getStockCard,
  getStockCardSummary,
  type StockCard,
  type StockCardSummaryRow,
} from "@/server/dto/stock-card";
import { getWeeklyUsage } from "@/server/dto/weekly-usage";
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
        <PageHeader title="Pemakaian" />
        <p className="text-sm text-muted-foreground">Belum ada gudang.</p>
      </>
    );
  }

  // Tahap 3 #14: Bulanan (kartu stok) atau Mingguan (pemakaian per minggu, semua barang).
  const weekly = text("view") === "weekly";
  const summary = await getStockCardSummary(db, user, active.id, from, to);
  const itemId = Number(text("item"));
  const selected = weekly ? null : (summary.find((row) => row.itemId === itemId) ?? null);
  const weeklyUsage = weekly ? await getWeeklyUsage(db, user, active.id, from, to) : null;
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
      <PageHeader title="Pemakaian">
        <a
          href={exportHref}
          aria-label={`Unduh Excel pemakaian ${active.name} ${period.label}`}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
        >
          <Download className="size-4" aria-hidden />
          Unduh Excel
        </a>
      </PageHeader>

      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih gudang"
            active={String(active.id)}
            items={warehouses.map((item) => ({
              key: String(item.id),
              label: item.name,
              href: `/super/stock/usage?${new URLSearchParams({ warehouse: String(item.id), month: period.month, ...(selected ? { item: String(selected.itemId) } : {}), ...(weekly ? { view: "weekly" } : {}) })}`,
              icon: item.type === "central" ? WarehouseIcon : Store,
            }))}
          />
        }
        end={
          <>
            <SegmentedNav
              label="Pilih rentang pemakaian"
              active={weekly ? "weekly" : "monthly"}
              items={[
                {
                  key: "monthly",
                  label: "Bulanan",
                  href: `/super/stock/usage?${query({})}`,
                },
                {
                  key: "weekly",
                  label: "Mingguan",
                  href: `/super/stock/usage?${query({ view: "weekly" })}`,
                },
              ]}
            />
            <MonthForm
              action="/super/stock/usage"
              month={period.month}
              hidden={{
                warehouse: String(active.id),
                ...(selected ? { item: String(selected.itemId) } : {}),
                ...(weekly ? { view: "weekly" } : {}),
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

      {card || weeklyUsage ? null : <UsageValueStrip rows={summary} periodLabel={period.label} />}

      {weeklyUsage ? (
        <WeeklyUsageTable
          usage={weeklyUsage}
          location={active.name}
          periodLabel={period.label}
          central={active.type === "central"}
        />
      ) : card ? (
        <StockCardLedger card={card} periodLabel={period.label} filter={itemFilter} />
      ) : (
        <StockCardSummary
          rows={summary}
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
function UsageValueStrip({
  rows,
  periodLabel,
}: {
  rows: StockCardSummaryRow[];
  periodLabel: string;
}) {
  const sum = (pick: (row: StockCardSummaryRow) => string | null) =>
    rows.reduce((total, row) => total + Number(pick(row) ?? 0), 0);
  const unpriced = rows.filter((row) => row.closingValue === null && Number(row.closing) !== 0);
  return (
    <SummaryStrip
      label={`Nilai persediaan ${periodLabel}`}
      items={[
        { label: "Nilai stok awal", value: formatRupiah(sum((row) => row.openingValue)) },
        {
          label: "Nilai pemakaian",
          value: formatRupiah(sum((row) => row.usageValue)),
          note: "Harga rata-rata bulan ini",
        },
        { label: "Nilai waste", value: formatRupiah(sum((row) => row.wasteValue)) },
        {
          label: "Nilai stok akhir",
          value: formatRupiah(sum((row) => row.closingValue)),
          note: unpriced.length > 0 ? `${unpriced.length} barang belum berharga` : undefined,
        },
      ]}
    />
  );
}

function StockCardSummary({
  rows,
  filter,
  itemHref,
}: {
  rows: StockCardSummaryRow[];
  filter: React.ReactNode;
  itemHref: (itemId: number) => string;
}) {
  return (
    <SectionCard>
      {filter}
      {/* HP: satu baris per barang, stok akhir di kanan; masuk dan keluar di bawah nama. */}
      <ul className="flex flex-col md:hidden">
        {rows.map((row) => (
          <li key={row.itemId} className="border-b last:border-0">
            <Link
              href={itemHref(row.itemId)}
              className="flex items-center justify-between gap-fib-2 py-fib-2"
            >
              <span className="flex min-w-0 items-center gap-fib-2">
                <ItemIcon category={row.category} />
                <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
                  <span className="font-medium">{row.name}</span>
                  <span className="text-xs text-muted-foreground">
                    Masuk {qtyOrDash(row.in, row.unit)} · Keluar {qtyOrDash(row.out, row.unit)}
                  </span>
                  {row.usageValue !== null && Number(row.usage) !== 0 ? (
                    <span className="text-xs text-muted-foreground">
                      Pemakaian {qty(row.usage, row.unit)} · {rupiahOrDash(row.usageValue)}
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-right">
                <span className="font-medium">{qty(row.closing, row.unit)}</span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <table className="w-full table-fixed border-collapse">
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
                Stok awal
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Masuk
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Keluar
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Stok akhir
              </th>
              <th scope="col" className={cn(headCell, numberCell)}>
                Nilai pemakaian
              </th>
              <th scope="col" className={headCell}>
                <span className="sr-only">Rincian</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.itemId}
                className="relative border-b transition-colors hover:bg-surface/60"
              >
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
          </tbody>
        </table>
      </div>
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
          { label: "Stok awal", value: qty(card.opening, unit), note: formatDateKey(card.from) },
          { label: "Masuk", value: qtyOrDash(card.in, unit) },
          { label: "Keluar", value: qtyOrDash(card.out, unit) },
          { label: "Stok akhir", value: qty(card.closing, unit), note: formatDateKey(card.to) },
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

        {/* HP: satu baris per mutasi, jumlah bertanda di kanan dan stok sesudahnya di bawahnya. */}
        <ul className={cn("flex flex-col md:hidden", card.entries.length === 0 && "hidden")}>
          {card.entries.map((entry) => (
            <li
              key={entry.id}
              className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0 last:border-0"
            >
              <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
                <span className="font-medium">{entry.label}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDateKey(entry.date)}
                  {entry.reference ? ` · ${entry.reference}` : ""}
                </span>
                {entry.href ? (
                  <Link href={entry.href} className="text-xs font-medium text-primary">
                    Buka dokumen
                  </Link>
                ) : null}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5 text-right leading-tight">
                <span className={cn("font-medium", entry.out && "text-destructive")}>
                  {entry.in ? `+${qty(entry.in, unit)}` : `-${qty(entry.out ?? "0", unit)}`}
                </span>
                <span className="text-xs text-muted-foreground">
                  Stok {qty(entry.balance, unit)}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <div className={cn("hidden", card.entries.length > 0 && "md:block")}>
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
                <td className={cn(bodyCell, "text-muted-foreground")}>Stok awal</td>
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
