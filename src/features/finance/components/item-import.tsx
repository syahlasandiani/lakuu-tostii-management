"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, CircleCheck, Download, FileUp, TriangleAlert } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { importItemsAction, previewImportAction } from "@/features/finance/actions";
import { cn } from "@/lib/utils";
import type { CheckedRow } from "@/server/services/item-import";

// Impor master barang (KF-38): unggah, pratinjau dengan tanda baris salah, lalu simpan semua.
export function ItemImport() {
  const [preview, setPreview] = useState<{
    rows: CheckedRow[];
    valid: boolean;
    newCategories: string[];
  } | null>(null);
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
        preview.rows.map(({ row, code, name, category, unit, price, warehouses, minStock }) => ({
          row,
          code,
          name,
          category,
          unit,
          price,
          warehouses,
          minStock,
        })),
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
      <Link
        href="/super/master/items"
        className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Master barang
      </Link>
      <PageHeader title="Impor barang dari Excel" />

      <SectionCard>
        <ol className="flex list-decimal flex-col gap-1 pl-fib-3 text-sm">
          <li>Unduh templat, isi satu barang per baris.</li>
          <li>
            Satuan: liter, kg, gram, pcs, atau pack. Gudang: nama gudang dipisah koma, atau
            &ldquo;Semua&rdquo;. Kategori baru dibuat otomatis.
          </li>
          <li>
            Unggah berkasnya, periksa pratinjau, lalu simpan. Satu baris salah membatalkan semua.
          </li>
        </ol>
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
            {done} barang berhasil diimpor.
          </p>
        ) : null}
      </SectionCard>

      {preview ? (
        <SectionCard
          title={`Pratinjau ${preview.rows.length} barang`}
          action={
            <Button className="h-11 px-fib-3" disabled={!preview.valid || pending} onClick={save}>
              Simpan semua
            </Button>
          }
        >
          {preview.valid ? (
            <p className="text-sm text-emerald-700">
              Semua baris benar.
              {preview.newCategories.length > 0
                ? ` Kategori baru: ${preview.newCategories.join(", ")}.`
                : ""}
            </p>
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
                    "Kategori",
                    "Satuan",
                    "Harga",
                    "Gudang",
                    "Catatan",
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
                    <td className="px-fib-1 py-fib-1">{row.name}</td>
                    <td className="px-fib-1 py-fib-1">
                      {row.category}
                      {row.newCategory ? (
                        <span className="text-xs text-primary"> (baru)</span>
                      ) : null}
                    </td>
                    <td className="px-fib-1 py-fib-1">{row.unitValue ?? row.unit}</td>
                    <td className="px-fib-1 py-fib-1">{row.price}</td>
                    <td className="px-fib-1 py-fib-1">{row.warehouses}</td>
                    <td className="px-fib-1 py-fib-1 text-red-800">{row.errors.join(" ")}</td>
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
