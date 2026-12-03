import {
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  PackagePlus,
  History,
  Package,
  ShoppingCart,
  Tag,
  Truck,
  UserRound,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkPagination } from "@/components/shared/pagination";
import { Field } from "@/components/shared/field";
import { Select } from "@/components/shared/select";
import { cardClass, SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { describeAudit, type AuditLookups } from "@/features/audit/lib/describe";
import { formatClock, formatDateKey, toDateKey } from "@/lib/format";
import type { AuditAction } from "@/generated/prisma/enums";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { AUDIT_PAGE_SIZE, listAuditLogs } from "@/server/services/audit-queries";
import { isValidDateKey, todayKey, previousDateKey } from "@/server/time";

const tableLabel: Record<string, string> = {
  count_sessions: "Rekap Stok",
  stock_counts: "Koreksi rekap stok",
  stock_movements: "Mutasi stok",
  items: "Barang",
  item_prices: "Harga",
  categories: "Kategori",
  warehouse_items: "Barang per gudang",
  warehouses: "Gudang/outlet",
  purchases: "Pembelian",
  shipments: "Pengiriman dan penerimaan",
  stock_requests: "Permintaan stok",
  waste_records: "Waste",
  periods: "Akhiri bulan",
  users: "Akun",
};

// Saringan jenis perubahan di Riwayat Aktivitas (spesifikasi 5.3): tambah, ubah, hapus.
const actionLabel: Record<AuditAction, string> = {
  create: "Tambah",
  update: "Ubah",
  delete: "Hapus",
};

// Ikon di depan setiap aktivitas, menurut jenis datanya.
const tableIcon: Record<string, LucideIcon> = {
  count_sessions: ClipboardCheck,
  stock_counts: ClipboardCheck,
  items: Package,
  item_prices: Tag,
  categories: Package,
  warehouse_items: Package,
  purchases: ShoppingCart,
  shipments: Truck,
  stock_requests: PackagePlus,
  waste_records: Trash2,
  periods: CalendarCheck,
  users: UserRound,
};

// Riwayat Aktivitas (KF-47): siapa mengubah apa, kapan, nilai lama dan baru, serta alasannya.
// Super Admin melihat semuanya; admin outlet hanya aktivitas yang menyangkut outletnya (lihat
// listAuditLogs), tanpa harga.
export async function AuditOverview({
  searchParams,
  area = "super",
}: {
  searchParams: PageProps<"/super/audit">["searchParams"];
  area?: "super" | "outlet";
}) {
  const user = await requirePageUser(area === "super" ? "super_admin" : "outlet_admin");
  const basePath = area === "super" ? "/super/audit" : "/outlet/audit";
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const filter = {
    table: text("table") || undefined,
    action: (text("action") || undefined) as AuditAction | undefined,
    userId: Number(text("user")) || undefined,
    from: isValidDateKey(text("from")) ? text("from") : undefined,
    to: isValidDateKey(text("to")) ? text("to") : undefined,
    page: Number(text("page")) || 1,
  };
  const [data, items, warehouses, categories] = await Promise.all([
    listAuditLogs(db, user, filter),
    db.item.findMany({ select: { id: true, name: true, unit: true } }),
    db.warehouse.findMany({ select: { id: true, name: true } }),
    db.category.findMany({ select: { id: true, name: true } }),
  ]);
  const lookups: AuditLookups = {
    items: new Map(items.map((item) => [item.id, { name: item.name, unit: item.unit }])),
    warehouses: new Map(warehouses.map((item) => [item.id, item.name])),
    categories: new Map(categories.map((item) => [item.id, item.name])),
    users: new Map(data.users.map((person) => [person.id, person.name])),
  };
  // Aktivitas dikelompokkan per hari, terbaru di atas, seperti daftar riwayat di iPhone.
  const today = todayKey();
  const yesterday = previousDateKey(today);
  const days: { key: string; label: string; rows: typeof data.rows }[] = [];
  for (const row of data.rows) {
    const key = toDateKey(new Date(row.changedAt));
    const last = days.at(-1);
    if (last?.key === key) last.rows.push(row);
    else
      days.push({
        key,
        label: key === today ? "Hari ini" : key === yesterday ? "Kemarin" : formatDateKey(key),
        rows: [row],
      });
  }
  const pageLink = (page: number) => {
    const query = new URLSearchParams(
      Object.entries({
        ...Object.fromEntries(Object.keys(params).map((key) => [key, text(key)])),
        page: String(page),
      }).filter(([, value]) => value !== ""),
    );
    return `${basePath}?${query}`;
  };

  return (
    <>
      <PageHeader title="Riwayat Aktivitas" />
      <SectionCard>
        <AutoSubmitForm
          action={basePath}
          className="grid grid-cols-2 gap-fib-2 sm:grid-cols-3 lg:grid-cols-5 lg:items-end"
        >
          <Field label="Jenis data" htmlFor="audit-table" className="col-span-2 sm:col-span-1">
            <Select id="audit-table" name="table" defaultValue={filter.table ?? ""}>
              <option value="">Semua data</option>
              {data.tables.map((table) => (
                <option key={table} value={table}>
                  {tableLabel[table] ?? table}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Jenis perubahan" htmlFor="audit-action">
            <Select id="audit-action" name="action" defaultValue={filter.action ?? ""}>
              <option value="">Semua perubahan</option>
              {Object.entries(actionLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Oleh" htmlFor="audit-user">
            <Select id="audit-user" name="user" defaultValue={filter.userId ?? ""}>
              <option value="">Semua pengguna</option>
              {data.users.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Dari tanggal" htmlFor="audit-from">
            <Input
              id="audit-from"
              type="date"
              name="from"
              defaultValue={filter.from}
              className="h-11"
            />
          </Field>
          <Field label="Sampai tanggal" htmlFor="audit-to">
            <Input id="audit-to" type="date" name="to" defaultValue={filter.to} className="h-11" />
          </Field>
        </AutoSubmitForm>
      </SectionCard>

      <h2 className="text-lg">Aktivitas</h2>
      {data.rows.length === 0 ? (
        <SectionCard>
          <EmptyState plain icon={History} title="Tidak ada aktivitas" />
        </SectionCard>
      ) : (
        days.map((day) => (
          <section key={day.key} aria-label={day.label} className="flex flex-col gap-fib-1">
            <h3 className="px-1 text-sm font-semibold text-muted-foreground">{day.label}</h3>
            <ul className={cn(cardClass, "flex flex-col divide-y overflow-hidden")}>
              {day.rows.map((row) => {
                const { title, details, more } = describeAudit(row, lookups);
                const Icon = tableIcon[row.tableName] ?? History;
                const heading = (
                  <>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-latte text-latte-foreground">
                      <Icon className="size-[1.125rem]" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-medium">{title}</span>
                      <span className="text-sm text-muted-foreground">
                        {row.changedBy} · {formatClock(new Date(row.changedAt))}
                      </span>
                      {row.reason ? (
                        <span className="text-sm text-muted-foreground">Alasan: {row.reason}</span>
                      ) : null}
                    </span>
                  </>
                );
                return (
                  <li key={row.id}>
                    {details.length === 0 ? (
                      <div className="flex items-start gap-fib-2 px-fib-2 py-fib-2 sm:px-fib-3">
                        {heading}
                      </div>
                    ) : (
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-start gap-fib-2 px-fib-2 py-fib-2 transition-colors outline-none hover:bg-surface/60 focus-visible:bg-surface focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset sm:px-fib-3 [&::-webkit-details-marker]:hidden">
                          {heading}
                          <ChevronDown
                            className="mt-2 size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-open:rotate-180"
                            aria-hidden
                          />
                        </summary>
                        {/* Rincian sejajar dengan judul (melewati ikon), baris bersekat tipis. */}
                        <dl className="mx-fib-2 mb-fib-2 divide-y rounded-lg bg-surface/70 px-fib-2 text-sm sm:mr-fib-3 sm:ml-[4.125rem]">
                          {details.map((detail, index) => (
                            <div
                              key={`${detail.label}-${index}`}
                              className="flex items-baseline justify-between gap-fib-2 py-fib-1"
                            >
                              <dt className="min-w-0 truncate text-muted-foreground">
                                {detail.label}
                              </dt>
                              <dd className="shrink-0 text-right font-medium">{detail.value}</dd>
                            </div>
                          ))}
                          {more > 0 ? (
                            <p className="py-fib-1 text-muted-foreground">
                              dan {more} barang lainnya
                            </p>
                          ) : null}
                        </dl>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      {data.pages > 1 ? (
        <LinkPagination
          page={data.page}
          pageSize={AUDIT_PAGE_SIZE}
          total={data.total}
          href={pageLink}
          noun="aktivitas"
        />
      ) : null}
    </>
  );
}
