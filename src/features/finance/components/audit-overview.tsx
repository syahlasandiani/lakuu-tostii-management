import Link from "next/link";
import { ChevronRight, History } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionCard } from "@/components/shared/section-card";
import { formatDateTime } from "@/lib/format";
import type { AuditAction } from "@/generated/prisma/enums";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listAuditLogs } from "@/server/services/audit-queries";
import { isValidDateKey } from "@/server/time";

const tableLabel: Record<string, string> = {
  attendances: "Absensi",
  count_sessions: "Cek Stok",
  stock_counts: "Koreksi Cek Stok",
  stock_movements: "Mutasi stok",
  daily_revenues: "Pemasukan",
  employees: "Karyawan",
  items: "Barang",
  item_prices: "Harga",
  categories: "Kategori",
  warehouse_items: "Barang per gudang",
  warehouses: "Gudang/outlet",
  purchases: "Pembelian",
  shipments: "Pengiriman",
  operating_expenses: "Operasional",
  reimbursements: "Reimburse",
  pay_rates: "Tarif gaji",
  periods: "Akhiri bulan",
  users: "Akun",
};

const actionLabel: Record<AuditAction, string> = {
  create: "Tambah",
  update: "Ubah",
  delete: "Hapus",
  approve: "Setujui",
  reject: "Tolak",
  cancel: "Batal",
  login: "Masuk",
};

const dateInputClass = "h-11 rounded-lg border border-input bg-card px-fib-2 text-sm shadow-xs";

// Nilai JSON ditampilkan apa adanya, diringkas bila terlalu panjang (misalnya potret laporan).
function JsonBlock({ title, value }: { title: string; value: unknown }) {
  if (value === null || value === undefined) return null;
  const text = JSON.stringify(value, null, 2);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <pre className="max-h-64 overflow-auto rounded-lg bg-surface p-fib-1 text-xs whitespace-pre-wrap break-all">
        {text.length > 4000 ? `${text.slice(0, 4000)}\n…` : text}
      </pre>
    </div>
  );
}

// Riwayat perubahan (KF-47): siapa mengubah apa, kapan, nilai lama dan baru, serta alasannya.
export async function AuditOverview({
  searchParams,
}: {
  searchParams: PageProps<"/super/audit">["searchParams"];
}) {
  const user = await requirePageUser("super_admin");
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
  const data = await listAuditLogs(db, user, filter);
  const pageLink = (page: number) => {
    const query = new URLSearchParams(
      Object.entries({
        ...Object.fromEntries(Object.keys(params).map((key) => [key, text(key)])),
        page: String(page),
      }).filter(([, value]) => value !== ""),
    );
    return `/super/audit?${query}`;
  };

  return (
    <>
      <PageHeader title="Riwayat perubahan" />
      <SectionCard>
        <form
          className="grid gap-fib-1 sm:grid-cols-3 lg:grid-cols-6 lg:items-end"
          action="/super/audit"
        >
          <label className="flex flex-col gap-fib-1 text-sm font-medium">
            Data
            <NativeSelect name="table" defaultValue={filter.table ?? ""}>
              <option value="">Semua</option>
              {data.tables.map((table) => (
                <option key={table} value={table}>
                  {tableLabel[table] ?? table}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-fib-1 text-sm font-medium">
            Aksi
            <NativeSelect name="action" defaultValue={filter.action ?? ""}>
              <option value="">Semua</option>
              {Object.entries(actionLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-fib-1 text-sm font-medium">
            Pengubah
            <NativeSelect name="user" defaultValue={filter.userId ?? ""}>
              <option value="">Semua</option>
              {data.users.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-fib-1 text-sm font-medium">
            Dari tanggal
            <input type="date" name="from" defaultValue={filter.from} className={dateInputClass} />
          </label>
          <label className="flex flex-col gap-fib-1 text-sm font-medium">
            Sampai tanggal
            <input type="date" name="to" defaultValue={filter.to} className={dateInputClass} />
          </label>
          <button
            type="submit"
            className="h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
          >
            Terapkan
          </button>
        </form>
      </SectionCard>

      <SectionCard
        title="Catatan"
        action={<p className="text-sm text-muted-foreground">{data.total} catatan</p>}
      >
        {data.rows.length === 0 ? (
          <EmptyState
            plain
            icon={History}
            title="Tidak ada catatan"
            description="Coba saringan lain."
          />
        ) : (
          <ul className="flex flex-col">
            {data.rows.map((row) => {
              const summary = (
                <>
                  <span className="w-36 shrink-0 text-muted-foreground">
                    {formatDateTime(new Date(row.changedAt))}
                  </span>
                  <span className="font-medium">{row.changedBy}</span>
                  <span>
                    {row.action === "login" ? (
                      "Masuk ke aplikasi"
                    ) : (
                      <>
                        {actionLabel[row.action]} {tableLabel[row.tableName] ?? row.tableName}
                        <span className="text-muted-foreground"> #{row.recordId}</span>
                      </>
                    )}
                  </span>
                  {row.reason ? (
                    <span className="text-muted-foreground">Alasan: {row.reason}</span>
                  ) : null}
                </>
              );
              const hasDetail = row.oldValues !== null || row.newValues !== null;
              return (
                <li key={row.id} className="border-b py-fib-1 last:border-0">
                  {hasDetail ? (
                    <details className="group">
                      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-fib-2 gap-y-1 text-sm">
                        <ChevronRight
                          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                          aria-hidden
                        />
                        {summary}
                      </summary>
                      <div className="mt-fib-1 grid gap-fib-1 md:grid-cols-2">
                        <JsonBlock title="Nilai lama" value={row.oldValues} />
                        <JsonBlock title="Nilai baru" value={row.newValues} />
                      </div>
                    </details>
                  ) : (
                    <div className="flex min-h-11 flex-wrap items-center gap-x-fib-2 gap-y-1 pl-6 text-sm">
                      {summary}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {data.pages > 1 ? (
          <nav aria-label="Halaman" className="flex items-center justify-between text-sm">
            {data.page > 1 ? (
              <Link
                href={pageLink(data.page - 1)}
                className="font-medium text-primary hover:underline"
              >
                Sebelumnya
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground">
              Halaman {data.page} dari {data.pages}
            </span>
            {data.page < data.pages ? (
              <Link
                href={pageLink(data.page + 1)}
                className="font-medium text-primary hover:underline"
              >
                Berikutnya
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </SectionCard>
    </>
  );
}
