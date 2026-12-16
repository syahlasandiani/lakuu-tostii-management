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
import { formatDateKey, toDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StockRequestRow } from "@/server/services/stock-request-queries";

function itemsLabel(row: StockRequestRow) {
  const more = row.itemCount - 2;
  return more > 0 ? `${row.itemSummary} +${more} lainnya` : row.itemSummary;
}

// Tabel permintaan, sama bentuknya untuk admin outlet dan Super Admin (dan tab Kiriman). Status
// permintaan yang menunggu menyebut lama menunggu; yang disetujui mengikuti status kirimannya.
function RequestTable({
  rows,
  href,
  showOutlet,
}: {
  rows: StockRequestRow[];
  href: (id: number) => string;
  showOutlet: boolean;
}) {
  const widths = showOutlet ? [18, 26, 12, 14, 18, 12] : [18, 34, 16, 20, 12];
  return (
    <table className="w-full table-fixed border-collapse">
      <colgroup>
        {widths.map((width, index) => (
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
          {showOutlet ? (
            <th scope="col" className={headCell}>
              Outlet
            </th>
          ) : null}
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
        {rows.map((row) => (
          <tr key={row.id} className="relative border-b transition-colors hover:bg-surface/60">
            <td className={cn(bodyCell, "whitespace-nowrap")}>
              <p>{formatDateKey(toDateKey(row.createdAt))}</p>
              <p className="text-xs text-muted-foreground">{row.number}</p>
            </td>
            {/* Ringkasan barang boleh dua baris, supaya "+2 lainnya" tidak terpotong. */}
            <td className={bodyCell}>
              <span className="line-clamp-2 break-words" title={itemsLabel(row)}>
                {itemsLabel(row)}
              </span>
            </td>
            {showOutlet ? <td className={bodyCell}>{row.outlet}</td> : null}
            <td className={bodyCell}>{row.requestedBy}</td>
            <td className={bodyCell}>
              <RequestStatusBadge
                status={row.status}
                shipmentStatus={row.shipmentStatus}
                since={row.status === "pending" ? row.createdAt : undefined}
              />
            </td>
            <td className={cn(bodyCell, "text-right")}>
              {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
              <Link
                href={href(row.id)}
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
          <RequestTable rows={waiting} href={href} showOutlet={false} />
        </SectionCard>
      )}
      {done.length > 0 ? (
        <SectionCard title="Riwayat (30 hari terakhir)">
          <RequestTable rows={done} href={href} showOutlet={false} />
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
          <RequestTable rows={pending} href={(id) => `/super/stock/requests/${id}`} showOutlet />
        </SectionCard>
      )}
    </>
  );
}
