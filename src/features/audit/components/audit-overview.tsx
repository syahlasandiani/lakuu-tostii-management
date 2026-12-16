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

import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { AutoSubmitForm } from "@/components/shared/auto-submit-form";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkPagination } from "@/components/shared/pagination";
import { DEFAULT_PAGE_SIZE, parsePageSize } from "@/components/shared/page-size";
import { Field } from "@/components/shared/field";
import { Select } from "@/components/shared/select";
import { cardClass } from "@/components/shared/section-card";
import { bodyCell, headCell, headRow } from "@/components/shared/table-styles";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  describeAudit,
  shownReason,
  type AuditDetail,
  type AuditLookups,
} from "@/features/audit/lib/describe";
import { formatClock, formatDateKey, toDateKey } from "@/lib/format";
import { nameInitials } from "@/lib/person-name";
import { requestNumber, shipmentNumber } from "@/lib/shipment-number";
import type { AuditAction } from "@/generated/prisma/enums";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { listAuditLogs } from "@/server/services/audit-queries";
import { isValidDateKey } from "@/server/time";

const tableLabel: Record<string, string> = {
  count_sessions: "Rekap stok",
  stock_counts: "Koreksi rekap stok",
  stock_movements: "Mutasi stok",
  items: "Barang",
  item_prices: "Harga",
  categories: "Kategori",
  warehouse_items: "Barang per gudang",
  warehouses: "Gudang/outlet",
  purchases: "Pembelian",
  shipments: "Pengiriman",
  stock_requests: "Permintaan stok",
  waste_records: "Barang terbuang",
  periods: "Akhiri bulan",
  users: "Akun",
};

// Saringan aksi di Riwayat Aktivitas (spesifikasi 5.3): tambah, ubah, hapus. Menyetujui, menolak,
// mengirim, dan membatalkan tercatat sebagai ubah, jadi labelnya menyebut itu supaya tidak ditebak.
const actionLabel: Record<AuditAction, string> = {
  create: "Tambah",
  update: "Ubah, setujui",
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
    pageSize: parsePageSize(text("size")),
  };
  // Rentang terbalik (alamat lama atau diketik) ditukar, supaya hasilnya tidak kosong diam-diam.
  if (filter.from && filter.to && filter.from > filter.to) {
    [filter.from, filter.to] = [filter.to, filter.from];
  }
  const [data, items, warehouses, categories, people] = await Promise.all([
    listAuditLogs(db, user, filter),
    db.item.findMany({ select: { id: true, name: true, unit: true } }),
    db.warehouse.findMany({ select: { id: true, name: true } }),
    db.category.findMany({ select: { id: true, name: true } }),
    // Nama akun untuk kalimat log akun, termasuk akun yang belum pernah beraktivitas.
    db.user.findMany({ select: { id: true, name: true } }),
  ]);
  // Nomor surat jalan kiriman yang muncul di halaman ini, supaya "Menerima kiriman" menyebut yang mana.
  const shipmentIds = data.rows
    .filter((row) => row.tableName === "shipments")
    .map((row) => Number(row.recordId))
    .filter((id) => Number.isInteger(id));
  // Begitu pula nomor permintaan, supaya "Menyetujui permintaan" menyebut yang mana.
  const requestIds = data.rows
    .filter((row) => row.tableName === "stock_requests")
    .map((row) => Number(row.recordId))
    .filter((id) => Number.isInteger(id));
  const [shipments, requests] = await Promise.all([
    shipmentIds.length > 0
      ? db.shipment.findMany({
          where: { id: { in: shipmentIds } },
          select: { id: true, createdAt: true },
        })
      : [],
    requestIds.length > 0
      ? db.stockRequest.findMany({
          where: { id: { in: requestIds } },
          select: { id: true, createdAt: true },
        })
      : [],
  ]);
  const lookups: AuditLookups = {
    shipments: new Map(
      shipments.map((item) => [String(item.id), shipmentNumber(item.id, item.createdAt)]),
    ),
    requests: new Map(
      requests.map((item) => [String(item.id), requestNumber(item.id, item.createdAt)]),
    ),
    items: new Map(items.map((item) => [item.id, { name: item.name, unit: item.unit }])),
    warehouses: new Map(warehouses.map((item) => [item.id, item.name])),
    categories: new Map(categories.map((item) => [item.id, item.name])),
    users: new Map(people.map((person) => [person.id, person.name])),
  };
  // Alamat halaman lain dengan saringan yang sama. Jumlah baris bawaan dan halaman 1 tidak ditulis.
  const link = (page: number, size: number) => {
    const query = new URLSearchParams(
      Object.entries({
        ...Object.fromEntries(Object.keys(params).map((key) => [key, text(key)])),
        page: page > 1 ? String(page) : "",
        size: size !== DEFAULT_PAGE_SIZE ? String(size) : "",
      }).filter(([, value]) => value !== ""),
    );
    return query.size > 0 ? `${basePath}?${query}` : basePath;
  };

  const anyFilter = Boolean(
    filter.table || filter.action || filter.userId || filter.from || filter.to,
  );
  const described = data.rows.map((row) => ({
    row,
    ...describeAudit({ ...row, logDate: toDateKey(new Date(row.changedAt)) }, lookups),
  }));

  return (
    <>
      <PageHeader title="Riwayat Aktivitas" />
      <section className={cn(cardClass, "flex flex-col gap-fib-2 p-fib-2 sm:p-fib-3")}>
        {/* Saringan di satu baris; pilihan pertama setiap daftar sudah menjelaskan dirinya. */}
        <AutoSubmitForm
          action={basePath}
          className="grid grid-cols-2 gap-fib-2 sm:grid-cols-3 lg:grid-cols-[1.15fr_1fr_1.2fr_1fr_1fr] lg:items-end"
        >
          {/* Jumlah baris per halaman ikut terbawa saat saringan berubah. */}
          {filter.pageSize !== DEFAULT_PAGE_SIZE ? (
            <input type="hidden" name="size" value={filter.pageSize} />
          ) : null}
          <Field label="Jenis data" htmlFor="audit-table" className="col-span-2 sm:col-span-1">
            <Select id="audit-table" name="table" defaultValue={filter.table ?? ""}>
              <option value="">Semua data</option>
              {[...data.tables]
                .sort((a, b) => (tableLabel[a] ?? a).localeCompare(tableLabel[b] ?? b, "id"))
                .map((table) => (
                  <option key={table} value={table}>
                    {tableLabel[table] ?? table}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Aksi" htmlFor="audit-action">
            <Select id="audit-action" name="action" defaultValue={filter.action ?? ""}>
              <option value="">Semua aksi</option>
              {Object.entries(actionLabel).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pengguna" htmlFor="audit-user">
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
              max={filter.to}
              className="h-11"
            />
          </Field>
          <Field label="Sampai tanggal" htmlFor="audit-to">
            {/* Kalender tidak menawarkan tanggal sebelum "Dari tanggal". */}
            <Input
              id="audit-to"
              type="date"
              name="to"
              defaultValue={filter.to}
              min={filter.from}
              className="h-11"
            />
          </Field>
        </AutoSubmitForm>

        {/* Jumlah total ditulis samar, seperti keterangan kecil di atas tabel. */}
        <div className="flex items-center justify-between gap-fib-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Total ({data.total.toLocaleString("id-ID")})
          </p>
          {anyFilter ? (
            <Link
              href={basePath}
              className="text-xs font-medium tracking-wide text-muted-foreground uppercase transition-colors hover:text-foreground"
            >
              Hapus filter
            </Link>
          ) : null}
        </div>

        {data.rows.length === 0 ? (
          <EmptyState plain icon={History} title="Tidak ada aktivitas" />
        ) : (
          <>
            {/* Empat kolom: tiga kolom sempit selebar isinya, sisanya untuk keterangan. Aksi tidak
                punya kolom sendiri karena kalimat keterangan sudah diawali kata kerjanya. */}
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                {/* Waktu muat "30 September 2026"; Jenis data muat "Koreksi rekap stok". */}
                <col className="w-[11rem]" />
                <col className="w-[11rem]" />
                <col className="w-[12rem]" />
                <col />
              </colgroup>
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={headCell}>
                    Waktu
                  </th>
                  <th scope="col" className={headCell}>
                    Pengguna
                  </th>
                  <th scope="col" className={headCell}>
                    Jenis data
                  </th>
                  <th scope="col" className={headCell}>
                    Keterangan
                  </th>
                </tr>
              </thead>
              <tbody>
                {described.map(({ row, title, details, more }) => {
                  const at = new Date(row.changedAt);
                  return (
                    <tr key={row.id} className="border-b align-top last:border-0">
                      <td className={cn(bodyCell, "py-fib-2")}>
                        <p className="whitespace-nowrap">{formatDateKey(toDateKey(at))}</p>
                        <p className="text-xs text-muted-foreground">{formatClock(at)} WIB</p>
                      </td>
                      <td className={cn(bodyCell, "py-fib-2")}>
                        <Person name={row.changedBy} role={row.changedByRole} />
                      </td>
                      <td className={cn(bodyCell, "py-fib-2")}>
                        <TableBadge table={row.tableName} />
                      </td>
                      <td className={cn(bodyCell, "py-fib-2")}>
                        <Description
                          title={title}
                          reason={shownReason(row.reason)}
                          details={details}
                          more={more}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <LinkPagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              href={(page) => link(page, data.pageSize)}
              pageSizeHref={(size) => link(1, size)}
              noun="aktivitas"
            />
          </>
        )}
      </section>
    </>
  );
}

// Pengguna: inisial dalam lingkaran, nama, dan perannya.
function Person({ name, role }: { name: string; role: string }) {
  return (
    <span className="flex min-w-0 items-center gap-fib-1">
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-latte text-xs font-medium text-latte-foreground"
        aria-hidden
      >
        {nameInitials(name)}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-xs text-muted-foreground">{role}</span>
      </span>
    </span>
  );
}

// Jenis data sebagai label berikon.
function TableBadge({ table }: { table: string }) {
  const Icon = tableIcon[table] ?? History;
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-latte px-fib-2 text-xs font-medium text-latte-foreground">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{tableLabel[table] ?? table}</span>
    </span>
  );
}

// Keterangan aktivitas; rincian nilai lama dan baru bisa dibuka.
function Description({
  title,
  reason,
  details,
  more,
}: {
  title: string;
  reason: string | null;
  details: AuditDetail[];
  more: number;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-pretty">{title}</p>
      {reason ? <p className="text-xs text-muted-foreground">Alasan: {reason}</p> : null}
      {details.length > 0 ? (
        <details className="group">
          <summary className="-mx-1 inline-flex cursor-pointer list-none items-center gap-0.5 rounded-sm px-1 text-xs font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            Rincian
            <ChevronDown
              className="size-3.5 transition-transform duration-200 ease-out group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <dl className="mt-fib-1 divide-y rounded-lg bg-surface/70 px-fib-2 text-sm">
            {details.map((detail, index) => (
              <div
                key={`${detail.label}-${index}`}
                className="flex items-baseline justify-between gap-fib-2 py-fib-1"
              >
                {/* Nama barang tidak diperas oleh nilai yang panjang: nilainya yang terlipat. */}
                <dt className="max-w-1/2 shrink-0 text-muted-foreground [overflow-wrap:anywhere]">
                  {detail.label}
                </dt>
                <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">
                  {detail.value}
                </dd>
              </div>
            ))}
            {more > 0 ? (
              <p className="py-fib-1 text-muted-foreground">dan {more} barang lainnya</p>
            ) : null}
          </dl>
        </details>
      ) : null}
    </div>
  );
}
