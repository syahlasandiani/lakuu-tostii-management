import Link from "next/link";
import { ChevronRight, PackagePlus, Plus, Store } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { PageToolbar } from "@/components/shared/page-toolbar";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedNav } from "@/components/shared/segmented-nav";
import { RequestStatusBadge } from "@/features/requests/components/request-status";
import { formatDateTime } from "@/lib/format";
import type { StockRequestRow } from "@/server/services/stock-request-queries";

function itemsLabel(row: StockRequestRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

// Satu baris per permintaan: barang yang diminta, nomor, siapa dan kapan, lalu statusnya.
// showOutlet: Super Admin melihat permintaan semua outlet, jadi nama outlet ikut ditulis.
function RequestRows({
  rows,
  href,
  showOutlet,
  showStatus,
}: {
  rows: StockRequestRow[];
  href: (id: number) => string;
  showOutlet: boolean;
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
              <span className="truncate font-medium">
                {showOutlet ? `${row.outlet}: ` : ""}
                {itemsLabel(row)}
              </span>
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
      {waiting.length === 0 ? (
        <EmptyState icon={PackagePlus} title="Tidak ada permintaan yang menunggu" />
      ) : (
        <SectionCard title={`Menunggu keputusan (${waiting.length})`}>
          <RequestRows rows={waiting} href={href} showOutlet={false} showStatus={false} />
        </SectionCard>
      )}
      {done.length > 0 ? (
        <SectionCard title="Riwayat (30 hari terakhir)">
          <RequestRows rows={done} href={href} showOutlet={false} showStatus />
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

// Super Admin: permintaan yang menunggu keputusan, terlama di atas supaya tidak terlewat.
// Permintaan yang sudah diputuskan tidak didaftar di sini: yang disetujui menjadi kiriman (menu
// Pengiriman, dengan tautan ke permintaannya), yang ditolak atau dibatalkan tercatat di Riwayat
// Aktivitas.
export function SuperRequestList({ pending, outlets, outlet }: SuperRequestListProps) {
  const href = (id: number) => `/super/stock/requests/${id}`;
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
          <RequestRows rows={pending} href={href} showOutlet showStatus={false} />
        </SectionCard>
      )}
    </>
  );
}
