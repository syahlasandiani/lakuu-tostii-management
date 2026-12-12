import Link from "next/link";
import { ChevronRight, PackagePlus, Plus, Store } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { bodyCell, headCell, headRow } from "@/components/shared/table-styles";
import { RequestStatusBadge } from "@/features/requests/components/request-status";
import { formatDateKey, formatDateTime, toDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StockRequestRow } from "@/server/services/stock-request-queries";

function itemsLabel(row: StockRequestRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

// Satu baris per permintaan: barang yang diminta, nomor, siapa dan kapan, lalu statusnya.
function RequestRows({
  rows,
  href,
  showStatus,
}: {
  rows: StockRequestRow[];
  href: (id: number) => string;
  showStatus: boolean;
}) {
  return (
    <ul className="flex flex-col">
      {rows.map((row) => (
        <li key={row.id} className="border-b last:border-0">
          <Link
            href={href(row.id)}
            className="flex items-center justify-between gap-fib-2 py-fib-2"
          >
            <span className="flex min-w-0 flex-col gap-1">
              <span className="truncate font-medium">{itemsLabel(row)}</span>
              <span className="text-xs text-muted-foreground">
                {row.number} · diminta {row.requestedBy}, {formatDateTime(row.createdAt)}
                {row.decidedBy && row.decidedAt
                  ? ` · diputuskan ${row.decidedBy}, ${formatDateTime(row.decidedAt)}`
                  : ""}
              </span>
              {showStatus ? (
                <RequestStatusBadge status={row.status} shipmentStatus={row.shipmentStatus} />
              ) : null}
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const primaryLink =
  "inline-flex h-11 items-center gap-1.5 self-start rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover";

// Admin outlet: permintaan yang menunggu di atas, riwayat 30 hari di bawah.
export function OutletRequestList({ rows }: { rows: StockRequestRow[] }) {
  const waiting = rows.filter((row) => row.status === "pending");
  const done = rows.filter((row) => row.status !== "pending");
  const href = (id: number) => `/outlet/requests/${id}`;
  return (
    <>
      <PageHeader title="Pengiriman">
        <Link href="/outlet/requests/new" className={primaryLink}>
          <Plus className="size-4" aria-hidden />
          Minta barang
        </Link>
      </PageHeader>
      <SectionTabs section="outletShipping" />
      {waiting.length === 0 && done.length === 0 ? (
        <EmptyState icon={PackagePlus} title="Tidak ada permintaan yang menunggu" />
      ) : waiting.length === 0 ? (
        // Riwayat ada: cukup satu baris, supaya riwayat tidak terdorong ke bawah.
        <SectionCard title="Menunggu keputusan (0)">
          <p className="text-sm text-muted-foreground">Tidak ada permintaan yang menunggu.</p>
        </SectionCard>
      ) : (
        <SectionCard title={`Menunggu keputusan (${waiting.length})`}>
          <RequestRows rows={waiting} href={href} showStatus={false} />
        </SectionCard>
      )}
      {done.length > 0 ? (
        <SectionCard title="Riwayat (30 hari terakhir)">
          <RequestRows rows={done} href={href} showStatus />
        </SectionCard>
      ) : null}
    </>
  );
}

type SuperRequestListProps = {
  pending: StockRequestRow[];
  outlets: { id: number; name: string }[];
  outlet: string;
};

// Super Admin: permintaan yang menunggu keputusan, terlama di atas supaya tidak terlewat. Bentuknya
// tabel yang sama dengan tab Kiriman; status menyebut lama menunggu. Permintaan yang sudah diputuskan tidak didaftar di sini: yang disetujui menjadi kiriman (menu
// Pengiriman, dengan tautan ke permintaannya), yang ditolak atau dibatalkan tercatat di Riwayat
// Aktivitas.
export function SuperRequestList({ pending, outlets, outlet }: SuperRequestListProps) {
  return (
    <>
      <PageHeader title="Pengiriman" />
      <SectionTabs section="shipping" />
      <PageToolbar
        start={
          <SegmentedNav
            label="Pilih outlet"
            active={outlet || "all"}
            items={[
              { key: "all", label: "Semua", href: "/super/stock/requests" },
              ...outlets.map((option) => ({
                key: String(option.id),
                label: option.name,
                href: `/super/stock/requests?${new URLSearchParams({ outlet: String(option.id) })}`,
                icon: Store,
              })),
            ]}
          />
        }
      />
      {pending.length === 0 ? (
        <EmptyState icon={PackagePlus} title="Tidak ada permintaan yang menunggu" />
      ) : (
        <SectionCard title={`Menunggu keputusan (${pending.length})`}>
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              {[18, 26, 12, 14, 18, 12].map((width, index) => (
                <col key={index} style={{ width: `${width}%` }} />
              ))}
            </colgroup>
            <thead>
              <tr className={headRow}>
                <th scope="col" className={headCell}>
                  Tanggal diminta
                </th>
                <th scope="col" className={headCell}>
                  Barang
                </th>
                <th scope="col" className={headCell}>
                  Outlet
                </th>
                <th scope="col" className={headCell}>
                  Diminta oleh
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
                <th scope="col" className={headCell}>
                  <span className="sr-only">Rincian</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pending.map((row) => (
                <tr
                  key={row.id}
                  className="relative border-b transition-colors hover:bg-surface/60"
                >
                  <td className={cn(bodyCell, "whitespace-nowrap")}>
                    <p>{formatDateKey(toDateKey(row.createdAt))}</p>
                    <p className="text-xs text-muted-foreground">{row.number}</p>
                  </td>
                  <td className={cn(bodyCell, "truncate")} title={itemsLabel(row)}>
                    {itemsLabel(row)}
                  </td>
                  <td className={bodyCell}>{row.outlet}</td>
                  <td className={bodyCell}>{row.requestedBy}</td>
                  <td className={bodyCell}>
                    <RequestStatusBadge status={row.status} since={row.createdAt} />
                  </td>
                  <td className={cn(bodyCell, "text-right")}>
                    {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
                    <Link
                      href={`/super/stock/requests/${row.id}`}
                      aria-label={`Rincian permintaan ${row.number} dari ${row.outlet}`}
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
        </SectionCard>
      )}
    </>
  );
}
