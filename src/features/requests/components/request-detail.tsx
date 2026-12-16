import Link from "next/link";
import { ChevronRight, Truck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/shared/back-link";
import { FlashToast } from "@/components/shared/flash-toast";
import { SectionCard } from "@/components/shared/section-card";
import { bodyCell, headCell, headRow, numberCell } from "@/components/shared/table-styles";
import {
  CancelRequestButton,
  RejectRequestButton,
} from "@/features/requests/components/request-actions";
import { RequestStatusBadge } from "@/features/requests/components/request-status";
import { formatDateTime, formatQuantity, formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StockRequestDetail } from "@/server/services/stock-request-queries";

const qty = (value: string, unit: string) => formatQuantity(Number(value), formatUnit(unit));

type RequestDetailProps = {
  request: StockRequestDetail;
  area: "super" | "outlet";
  justSaved?: boolean;
};

// Rincian satu permintaan stok. Super Admin melihat stok Pusat yang tersedia dan tombol Proses atau
// Tolak; admin outlet melihat stok outletnya sendiri dan tombol Batalkan. Setelah disetujui, kolom
// "Disetujui" menunjukkan jumlah yang masuk kiriman (bisa beda dari yang diminta). Kartu kiriman
// hanya menyebut nomornya: statusnya (Disiapkan, Dikirim, Diterima) sudah tampil di judul.
export function RequestDetail({ request, area, justSaved = false }: RequestDetailProps) {
  const isSuper = area === "super";
  const waiting = request.status === "pending";
  const approved = request.status === "approved";
  const stockLabel = isSuper ? "Tersedia di Pusat" : "Stok outlet sekarang";
  const showStock = waiting && request.items.some((line) => line.stock !== null);
  // Stok Pusat kurang dari yang diminta: ditulis "kurang" supaya Super Admin tahu jumlahnya perlu
  // dikurangi. Stok outlet tidak diberi tanda (justru wajar bila sedikit).
  const short = (line: StockRequestDetail["items"][number]) =>
    isSuper && line.stock !== null && Number(line.stock) < Number(line.quantity);
  const shipmentHref = request.shipment
    ? isSuper
      ? `/super/stock/shipments/${request.shipment.id}`
      : `/outlet/shipments/${request.shipment.id}`
    : null;

  return (
    <>
      {/* Daftar Super Admin hanya memuat yang menunggu: permintaan yang sudah disetujui dibuka dari
          kirimannya, jadi kembali ke kiriman itu. Daftar outlet memuat riwayatnya juga. */}
      {isSuper && request.shipment ? (
        <BackLink href={`/super/stock/shipments/${request.shipment.id}`}>
          Kiriman {request.shipment.number}
        </BackLink>
      ) : (
        <BackLink href={isSuper ? "/super/stock/requests" : "/outlet/requests"}>
          {isSuper ? "Permintaan menunggu" : "Semua permintaan"}
        </BackLink>
      )}
      {justSaved ? <FlashToast message="Permintaan terkirim ke Super Admin." /> : null}
      <PageHeader
        title={
          <>
            Permintaan {request.outlet}{" "}
            {/* Sama dengan daftar: permintaan yang menunggu menyebut sudah berapa lama. */}
            <RequestStatusBadge
              status={request.status}
              shipmentStatus={request.shipment?.status}
              since={new Date(request.createdAt)}
            />
          </>
        }
        description={[
          request.number,
          `diminta ${request.requestedBy}, ${formatDateTime(request.createdAt)}`,
          request.note ? `catatan: ${request.note}` : null,
          // Pembatalan cukup satu keterangan, tidak perlu kartu sendiri.
          request.cancelled
            ? `dibatalkan ${request.cancelled.by ?? ""}, ${formatDateTime(request.cancelled.at)}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {waiting && isSuper ? (
          <>
            <Link
              href={`/super/stock/shipments/new?request=${request.id}`}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              <Truck className="size-4" aria-hidden />
              Setujui dan siapkan
            </Link>
            <RejectRequestButton requestId={request.id} outlet={request.outlet} />
          </>
        ) : null}
        {waiting && !isSuper ? <CancelRequestButton requestId={request.id} /> : null}
      </PageHeader>

      {request.status === "rejected" ? (
        <SectionCard>
          <p className="text-sm">
            Ditolak {request.decidedBy ?? ""}
            {request.decidedAt ? `, ${formatDateTime(request.decidedAt)}` : ""}.
          </p>
          <p className="text-sm">
            <span className="text-muted-foreground">Alasan: </span>
            {request.decisionNote}
          </p>
        </SectionCard>
      ) : null}

      {approved && request.shipment && shipmentHref ? (
        <SectionCard>
          <Link href={shipmentHref} className="flex items-center justify-between gap-fib-2">
            <span className="flex min-w-0 flex-col gap-1">
              <span className="font-medium">Kiriman {request.shipment.number}</span>
              <span className="text-sm text-muted-foreground">
                Disetujui {request.decidedBy ?? ""}
                {request.decidedAt ? `, ${formatDateTime(request.decidedAt)}` : ""}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </SectionCard>
      ) : null}

      <SectionCard title="Barang">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cn(headCell, "w-1/2")}>
                Barang
              </th>
              {showStock ? (
                <th scope="col" className={cn(headCell, numberCell)}>
                  {stockLabel}
                </th>
              ) : null}
              <th scope="col" className={cn(headCell, numberCell)}>
                Diminta
              </th>
              {approved ? (
                <th scope="col" className={cn(headCell, numberCell)}>
                  Disetujui
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {request.items.map((line) => (
              <tr key={line.itemId} className="border-b align-top">
                <td className={bodyCell}>
                  <p className="font-medium">{line.name}</p>
                  <p className="text-xs text-muted-foreground">{line.code}</p>
                </td>
                {showStock ? (
                  <td className={cn(bodyCell, numberCell, short(line) && "text-warning")}>
                    {line.stock === null ? "–" : qty(line.stock, line.unit)}
                    {short(line) ? " · kurang" : ""}
                  </td>
                ) : null}
                <td className={cn(bodyCell, numberCell)}>{qty(line.quantity, line.unit)}</td>
                {approved ? (
                  <td className={cn(bodyCell, numberCell)}>
                    <ApprovedQuantity line={line} />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
    </>
  );
}

// Jumlah yang disetujui; ditulis "diubah" bila berbeda dari yang diminta (warna saja tidak cukup).
function ApprovedQuantity({ line }: { line: StockRequestDetail["items"][number] }) {
  if (line.approvedQuantity === null) return null;
  const changed = Number(line.approvedQuantity) !== Number(line.quantity);
  if (Number(line.approvedQuantity) === 0) {
    return <span className="text-warning">Tidak dikirim</span>;
  }
  return (
    <span className={cn(changed && "text-warning")}>
      {qty(line.approvedQuantity, line.unit)}
      {changed ? " · diubah" : ""}
    </span>
  );
}
