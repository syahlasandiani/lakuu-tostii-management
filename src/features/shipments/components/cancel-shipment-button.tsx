"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Ban } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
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
import { cancelShipmentAction } from "@/features/shipments/actions";
import { ButtonStatus } from "@/components/shared/button-status";
import { shortTextError } from "@/lib/reason";

// Pembatalan menghapus perpindahan stok, tetapi surat jalannya tetap ada dengan status Dibatalkan;
// alasan wajib dan tercatat di log perubahan.
export function CancelShipmentButton({
  shipmentId,
  number,
  destination,
  itemCount,
  requestNumber,
}: {
  shipmentId: number;
  number: string;
  destination: string;
  itemCount: number;
  // Nomor permintaan outlet bila kiriman ini dibuat dari permintaan; permintaan itu dibuka lagi.
  requestNumber: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Alasan kosong ditandai di kolomnya; galat lain dari server tampil di bawah.
  const [attempted, setAttempted] = useState(false);
  const reasonError = attempted ? shortTextError(reason, "Tulis alasan pembatalan.") : undefined;
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button
        variant="outline"
        className="h-11 px-fib-2 text-destructive"
        onClick={() => setOpen(true)}
      >
        <Ban aria-hidden />
        Batalkan
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setError(null);
            setAttempted(false);
          }
        }}
      >
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            // Kolom alasan wajib diisi, jadi kursor langsung di sana (bukan di tombol Batal).
            event.preventDefault();
            document.getElementById("cancel-reason")?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              Batalkan kiriman {number} ke {destination}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {itemCount} barang kembali ke stok Gudang Pusat.
              {requestNumber ? ` Permintaan ${requestNumber} kembali menunggu persetujuan.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label="Alasan pembatalan" htmlFor="cancel-reason">
            <Input
              id="cancel-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="h-11"
              {...invalidProps(reasonError, "cancel-reason")}
            />
            <FieldError id="cancel-reason" message={reasonError} />
          </Field>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                setAttempted(true);
                if (reason.trim().length < 3) {
                  document.getElementById("cancel-reason")?.focus();
                  return;
                }
                startTransition(async () => {
                  const result = await cancelShipmentAction(shipmentId, reason);
                  if (result.ok) {
                    toast.success("Kiriman dibatalkan.");
                    setOpen(false);
                  } else setError(result.message);
                });
              }}
            >
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Batalkan kiriman
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
