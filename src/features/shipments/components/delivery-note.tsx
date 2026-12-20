import { BackLink } from "@/components/shared/back-link";
import { LogoMark } from "@/components/layout/logo-mark";
import { PrintButton } from "@/features/shipments/components/print-button";
import { formatDateKey, formatDateTime, formatQuantity, formatUnit } from "@/lib/format";
import { formatPersonName } from "@/lib/person-name";
import { cn } from "@/lib/utils";
import type { DeliveryNote as DeliveryNoteData } from "@/server/services/shipment-queries";

const cell = "border border-zinc-300 px-2 py-1.5 align-top";

// Nama orang ditulis seragam di seluruh surat (huruf kapital di awal kata).
const person = (name: string | null) => (name ? formatPersonName(name) : null);

// Surat jalan satu kiriman, siap dicetak di kertas A4 atau disimpan sebagai PDF. Ikut bersama
// barang. Pengirim dan pengantar menandatangani di aplikasi saat menekan Kirim, penerima saat
// menekan Diterima; tanda tangan itu tampil di sini. Kiriman lama yang belum punya tanda tangan
// digital tetap bisa ditandatangani di kertas. Isinya sama untuk Super Admin dan admin outlet.
export function DeliveryNote({ note, back }: { note: DeliveryNoteData; back: string }) {
  const cancelled = note.cancellation;
  // Baris "Diterima" hanya untuk kiriman yang benar-benar sudah diterima; Disiapkan dan Dikirim belum.
  const received = ["received", "shortfall_open", "shortfall_done"].includes(note.status);
  // Penerima: nama yang diarsipkan bersama tanda tangan; sebelum itu, akun yang menekan Diterima.
  const receiverName = person(note.receiver?.name ?? note.receivedBy);
  const info: [string, string][] = [
    ["Tanggal kirim", formatDateKey(note.date)],
    ["Dari", note.origin],
    ["Tujuan", note.destination],
    ...(note.sender ? ([["Pengirim", person(note.sender.name) ?? "–"]] as [string, string][]) : []),
    ["Pengantar", person(note.carrierName) ?? "–"],
    ["Dicatat oleh", person(note.createdBy) ?? "–"],
    ["Waktu dicatat", formatDateTime(note.createdAt)],
    ...(note.shippedAt
      ? ([["Waktu berangkat", formatDateTime(note.shippedAt)]] as [string, string][])
      : []),
    ...(received
      ? ([
          ["Diterima oleh", receiverName ?? "–"],
          ["Waktu diterima", note.receivedAt ? formatDateTime(note.receivedAt) : "–"],
        ] as [string, string][])
      : []),
    ...(cancelled
      ? ([
          ["Dibatalkan", formatDateTime(cancelled.at)],
          ["Dibatalkan oleh", person(cancelled.by) ?? "–"],
          ["Alasan batal", cancelled.reason],
        ] as [string, string][])
      : []),
    ...(note.note ? ([["Catatan", note.note]] as [string, string][]) : []),
    ...(note.receiptNote ? ([["Catatan penerima", note.receiptNote]] as [string, string][]) : []),
  ];
  // Sebelum dikirim, kolom pengirim dan pengantar kosong: diisi saat menekan Kirim. Kiriman lama
  // (tanpa tanda tangan pengirim) tetap menampilkan pencatatnya untuk ditandatangani di kertas.
  const sent = note.shippedAt !== null;
  const signatures: { label: string; name: string | null; image?: string }[] = [
    {
      label: "Pengirim",
      name: note.sender ? person(note.sender.name) : sent ? person(note.createdBy) : null,
      image: note.sender?.signature,
    },
    {
      label: "Pengantar",
      name: sent ? person(note.carrierName) : null,
      image: note.carrierSignature ?? undefined,
    },
    // Kosong sampai barang diterima, supaya ditandatangani orang yang benar-benar menerima.
    {
      label: "Penerima",
      name: received ? receiverName : null,
      image: note.receiver?.signature,
    },
  ];

  return (
    <div className="flex min-h-svh flex-col items-center gap-fib-3 bg-canvas px-fib-2 py-fib-4 print:block print:bg-white print:p-0">
      <div className="flex w-full max-w-[210mm] items-center justify-between gap-fib-2 print:hidden">
        <BackLink href={back}>Kembali ke kiriman</BackLink>
        <PrintButton />
      </div>

      <article className="w-full max-w-[210mm] rounded-xl border bg-white p-fib-3 text-[13px] leading-snug text-zinc-900 p-[12mm] print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex items-start justify-between gap-6 border-b-2 border-zinc-900 pb-4">
          <div className="flex items-center gap-3">
            <LogoMark className="size-11" />
            <div>
              <p className="text-base font-semibold">Lakuu &amp; Tostii</p>
              <p className="text-xs text-zinc-600">Manajemen Stok</p>
            </div>
          </div>
          <div className="text-right">
            <h1 className="text-xl font-semibold">SURAT JALAN</h1>
            <p className="mt-1 font-medium">{note.number}</p>
            {/* Surat jalan yang dibatalkan tetap bisa dibuka dan dicetak, dengan tanda jelas. */}
            {cancelled ? (
              <p className="mt-1 inline-block rounded border-2 border-red-700 px-2 py-0.5 text-sm font-semibold text-red-700">
                DIBATALKAN
              </p>
            ) : null}
          </div>
        </header>

        <dl className="mt-4 grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-1">
          {info.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-zinc-600">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-zinc-100 text-left">
                <th scope="col" className={cn(cell, "w-8 text-center")}>
                  No
                </th>
                <th scope="col" className={cell}>
                  Kode
                </th>
                <th scope="col" className={cell}>
                  Barang
                </th>
                <th scope="col" className={cell}>
                  Satuan
                </th>
                <th scope="col" className={cn(cell, "text-right")}>
                  Jumlah dikirim
                </th>
                <th scope="col" className={cn(cell, "text-right")}>
                  Jumlah diterima
                </th>
                <th scope="col" className={cn(cell, "w-36")}>
                  Catatan
                </th>
              </tr>
            </thead>
            <tbody>
              {note.items.map((line, index) => {
                const sent = Number(line.quantity);
                const got = line.receivedQuantity === null ? null : Number(line.receivedQuantity);
                const short = got !== null && got < sent ? sent - got : 0;
                return (
                  <tr key={line.code}>
                    <td className={cn(cell, "text-center")}>{index + 1}</td>
                    <td className={cell}>{line.code}</td>
                    <td className={cell}>{line.name}</td>
                    <td className={cell}>{formatUnit(line.unit)}</td>
                    <td className={cn(cell, "text-right")}>{formatQuantity(sent)}</td>
                    {/* Kosong selama belum diterima: diisi tangan oleh penerima saat mencocokkan. */}
                    <td className={cn(cell, "h-8 text-right")}>
                      {got === null ? "" : formatQuantity(got)}
                    </td>
                    <td className={cell}>
                      {short > 0 ? `Kurang ${formatQuantity(short, formatUnit(line.unit))}` : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <section
          aria-label="Tanda tangan"
          className="mt-8 grid grid-cols-3 gap-6 break-inside-avoid"
        >
          {signatures.map(({ label, name, image }) => (
            <div key={label} className="flex flex-col items-center text-center">
              <p className="text-zinc-600">{label}</p>
              <div className="flex h-20 w-full items-end justify-center">
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- gambar data URL dari arsip
                  <img
                    src={image}
                    alt={`Tanda tangan ${name ?? label}`}
                    className="max-h-20 w-full object-contain"
                  />
                ) : null}
              </div>
              <p className="w-full border-t border-zinc-900 pt-1 font-medium">{name ?? " "}</p>
            </div>
          ))}
        </section>

        <p className="mt-8 text-xs text-zinc-500">
          Dicetak dari aplikasi Manajemen Stok Lakuu &amp; Tostii. Nomor surat jalan berlaku untuk
          satu pengiriman.
        </p>
      </article>
    </div>
  );
}
