"use client";

import { useState, useTransition } from "react";
import { CircleCheck, Download, FileUp, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { importItemsAction, previewImportAction } from "@/features/finance/actions";
import { cn } from "@/lib/utils";
import type { CheckedRow, ImportStatus } from "@/server/services/item-import";

const statusLabel: Record<ImportStatus, string> = {
  new: "Baru",
  updated: "Diperbarui",
  unchanged: "Tidak berubah",
};

// Impor master barang (spesifikasi 6.4): unggah, pratinjau dengan tanda baris salah, lalu simpan.
export function ItemImport({ today }: { today: string }) {
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [preview, setPreview] = useState<{ rows: CheckedRow[]; valid: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    setDone(null);
    setPreview(null);
    const form = new FormData();
    form.set("file", file);
    form.set("effectiveFrom", effectiveFrom);
    startTransition(async () => {
      const result = await previewImportAction(form);
      if (result.ok) setPreview(result.data);
      else setError(result.message);
    });
  }

  function save() {
    if (!preview) return;
    startTransition(async () => {
      const result = await importItemsAction(
        preview.rows.map(
          ({ row, code, name, category, unit, price, priceIsNumber, warehouses }) => ({
            row,
            code,
            name,
            category,
            unit,
            price,
            priceIsNumber,
            warehouses,
          }),
        ),
        effectiveFrom,
      );
      if (result.ok) {
        setDone(result.data.count);
        setPreview(null);
      } else setError(result.message);
    });
  }

  const errorCount = preview?.rows.filter((row) => row.errors.length > 0).length ?? 0;

  return (
    <>
      <PageHeader
        title="Impor Excel"
        description="Periksa berkas lebih dulu. Tidak ada yang disimpan sampai Anda menekan Simpan impor, dan satu baris salah membatalkan seluruh impor."
      />

      <SectionCard>
        <h2 className="text-base font-semibold">Format berkas</h2>
        <ul className="flex list-disc flex-col gap-1 pl-fib-3 text-sm">
          <li>
            Berkas .xlsx maksimal 1 MB dan 2000 baris. Baris pertama berisi kolom kode, nama,
            kategori, satuan, harga, dan gudang.
          </li>
          <li>
            Kode yang sudah ada berarti memperbarui barang itu (nama, kategori, harga, gudang).
          </li>
          <li>Kategori harus sudah ada di tab Kategori.</li>
          <li>Satuan: liter, ml, kg, gram, pcs, atau pack.</li>
          <li>Harga boleh kosong. Harga baru ditambahkan mulai tanggal di bawah.</li>
          <li>Gudang: nama gudang dipisah koma, atau &ldquo;semua&rdquo;.</li>
        </ul>
        <h2 className="text-base font-semibold">Unggah berkas</h2>
        <Field label="Harga berlaku mulai" htmlFor="import-effective-from">
          <Input
            id="import-effective-from"
            type="date"
            value={effectiveFrom}
            max={today}
            onChange={(event) => {
              setEffectiveFrom(event.target.value);
              setPreview(null);
            }}
            className="h-11 sm:w-52"
          />
        </Field>
        <div className="flex flex-wrap gap-fib-1">
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <a href="/api/export?type=item-template">
              <Download aria-hidden />
              Unduh templat
            </a>
          </Button>
          <label
            className={cn(
              "inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-fib-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover",
              pending && "pointer-events-none opacity-60",
            )}
          >
            <FileUp className="size-4" aria-hidden />
            {pending ? "Memproses..." : "Pilih berkas Excel"}
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label="Berkas Excel barang"
              onChange={(event) => {
                upload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        <FormError message={error} />
        {done !== null ? (
          <p
            role="status"
            className="flex items-center gap-fib-1 rounded-lg bg-emerald-50 p-fib-2 text-sm text-emerald-800"
          >
            <CircleCheck className="size-4" aria-hidden />
            {done} barang disimpan.
          </p>
        ) : null}
      </SectionCard>

      {preview ? (
        <SectionCard
          title={`Pratinjau ${preview.rows.length} barang`}
          action={
            <Button className="h-11 px-fib-3" disabled={!preview.valid || pending} onClick={save}>
              Simpan impor
            </Button>
          }
        >
          {preview.valid ? (
            <p className="text-sm text-emerald-700">Semua baris benar.</p>
          ) : (
            <p className="flex items-center gap-fib-1 text-sm text-amber-800">
              <TriangleAlert className="size-4" aria-hidden />
              {errorCount} baris perlu diperbaiki di Excel, lalu unggah ulang.
            </p>
          )}
          <div className="relative -mx-fib-2 overflow-x-auto px-fib-2 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[44rem] border-collapse text-sm">
              <thead>
                <tr className="bg-surface text-left text-xs">
                  {[
                    "Baris",
                    "Kode",
                    "Nama",
                    "Satuan",
                    "Harga",
                    "Gudang",
                    "Status",
                    "Keterangan",
                  ].map((title) => (
                    <th key={title} scope="col" className="h-11 px-fib-1 font-medium">
                      {title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr
                    key={row.row}
                    className={cn("border-b align-top", row.errors.length > 0 && "bg-red-50")}
                  >
                    <td className="px-fib-1 py-fib-1">{row.row}</td>
                    <td className="px-fib-1 py-fib-1 font-medium">{row.code}</td>
                    <td className="px-fib-1 py-fib-1">
                      {row.name}
                      <span className="block text-xs text-muted-foreground">{row.category}</span>
                    </td>
                    <td className="px-fib-1 py-fib-1">{row.unit}</td>
                    <td className="px-fib-1 py-fib-1">{row.price}</td>
                    <td className="px-fib-1 py-fib-1">{row.warehouses}</td>
                    <td className="px-fib-1 py-fib-1">{statusLabel[row.status]}</td>
                    <td className="px-fib-1 py-fib-1">
                      {row.errors.length > 0 ? (
                        <span className="text-red-800">{row.errors.join(" ")}</span>
                      ) : null}
                      {row.warnings.length > 0 ? (
                        <span className="block text-amber-800">{row.warnings.join(" ")}</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}
    </>
  );
}
