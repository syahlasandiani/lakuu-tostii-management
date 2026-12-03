"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Ban } from "lucide-react";

import { Field } from "@/components/shared/field";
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

// Pembatalan menghapus perpindahan stok, tetapi surat jalannya tetap ada dengan status Dibatalkan;
// alasan wajib dan tercatat di log perubahan.
export function CancelShipmentButton({
  shipmentId,
  destination,
}: {
  shipmentId: number;
  destination: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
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
          if (!next) setError(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan pengiriman ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Barang dianggap tidak pernah dikirim: stok Gudang Pusat kembali seperti semula, dan
              stok {destination} tidak berubah.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label="Alasan pembatalan" htmlFor="cancel-reason">
            <Input
              id="cancel-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Misalnya salah outlet tujuan"
              className="h-11"
            />
          </Field>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await cancelShipmentAction(shipmentId, reason);
                  if (result.ok) {
                    toast.success("Pengiriman dibatalkan.");
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Batalkan pengiriman
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
