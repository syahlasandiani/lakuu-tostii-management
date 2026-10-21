"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reviewAdjustmentAction } from "@/features/stock/actions";
import { formatDateKey, formatQuantity, formatUnit } from "@/lib/format";

type Row = {
  id: number;
  date: string;
  quantity: string;
  warehouseId: number;
  warehouse: string;
  code: string;
  name: string;
  unit: string;
};

// Penyesuaian plus (tanda kuning): sisa fisik lebih banyak dari catatan sistem.
export function ReviewList({ rows }: { rows: Row[] }) {
  const [active, setActive] = useState<Row | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <PageHeader title="Penyesuaian Stok" />
      <SectionCard>
        {rows.length === 0 ? (
          <EmptyState
            plain
            icon={CircleCheck}
            title="Tidak ada yang perlu ditinjau"
            description="Semua penyesuaian sudah diperiksa."
          />
        ) : (
          <ul className="flex flex-col">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-fib-1 border-b py-fib-2 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col leading-tight">
                  <span className="font-medium">
                    {row.name} lebih {formatQuantity(Number(row.quantity), formatUnit(row.unit))}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {row.warehouse} · {formatDateKey(row.date)} · {row.code}
                  </span>
                </div>
                <div className="flex gap-fib-1">
                  <Button asChild variant="outline" className="h-11 px-fib-2">
                    <Link href={`/super/daily?warehouse=${row.warehouseId}&date=${row.date}`}>
                      Lihat hari itu
                    </Link>
                  </Button>
                  <Button
                    className="h-11 px-fib-2"
                    disabled={pending}
                    onClick={() => {
                      setNote("");
                      setError(null);
                      setActive(row);
                    }}
                  >
                    Sudah ditinjau
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <FormError message={error} />
      </SectionCard>

      <AlertDialog open={active !== null} onOpenChange={(open) => !open && setActive(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tandai sudah ditinjau?</AlertDialogTitle>
            <AlertDialogDescription>
              {active
                ? `${active.name} di ${active.warehouse}, ${formatDateKey(active.date)}.`
                : null}{" "}
              Bila angkanya berubah nanti, tanda kuning muncul lagi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label="Catatan (opsional)" htmlFor="review-note">
            <Input
              id="review-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Contoh: barang titipan dari Pusat"
              autoComplete="off"
              className="h-11"
            />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button
              onClick={() => {
                const row = active!;
                setActive(null);
                startTransition(async () => {
                  const result = await reviewAdjustmentAction(row.id, note);
                  if (result.ok) toast.success(`${row.name} ditandai sudah ditinjau.`);
                  else setError(result.message);
                });
              }}
            >
              Ya, sudah ditinjau
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
