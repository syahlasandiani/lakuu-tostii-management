"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ButtonStatus } from "@/components/shared/button-status";
import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { rowActionDanger } from "@/components/shared/table-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelWasteAction } from "@/features/waste/actions";
import { shortTextError } from "@/lib/reason";

// Membatalkan catatan waste yang salah. Catatannya tetap ada dengan tanda dibatalkan; stok dan
// pemakaian kembali seperti sebelum dicatat. Alasan wajib.
export function CancelWasteButton({ wasteId, label }: { wasteId: number; label: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Alasan kosong ditandai di kolomnya; galat lain dari server tampil di bawah.
  const [attempted, setAttempted] = useState(false);
  const fieldId = `cancel-waste-${wasteId}`;
  const reasonError = attempted ? shortTextError(reason, "Tulis alasan pembatalan.") : undefined;
  const [pending, startTransition] = useTransition();

  return (
    <>
      <button type="button" className={rowActionDanger} onClick={() => setOpen(true)}>
        Batalkan
      </button>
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
            document.getElementById(fieldId)?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan catatan {label}?</AlertDialogTitle>
          </AlertDialogHeader>
          <Field label="Alasan pembatalan" htmlFor={fieldId}>
            <Input
              id={fieldId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="h-11"
              {...invalidProps(reasonError, fieldId)}
            />
            <FieldError id={fieldId} message={reasonError} />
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
                  document.getElementById(fieldId)?.focus();
                  return;
                }
                startTransition(async () => {
                  const result = await cancelWasteAction(wasteId, reason);
                  if (result.ok) {
                    toast.success("Catatan barang terbuang dibatalkan.");
                    setOpen(false);
                  } else setError(result.message);
                });
              }}
            >
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Batalkan catatan
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
