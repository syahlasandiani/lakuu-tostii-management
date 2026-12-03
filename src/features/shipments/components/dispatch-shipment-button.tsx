"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";

import { ButtonStatus } from "@/components/shared/button-status";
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
import { dispatchShipmentAction } from "@/features/shipments/actions";

// Tombol Kirim: kiriman yang sudah disiapkan diberangkatkan ke outlet. Setelah ini isinya terkunci
// dan outlet bisa menekan Diterima. Nama pengantar (bila belum diisi) dilengkapi di sini.
export function DispatchShipmentButton({
  shipmentId,
  destination,
  carrierName,
}: {
  shipmentId: number;
  destination: string;
  carrierName: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [carrier, setCarrier] = useState(carrierName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button className="h-11 px-fib-3" onClick={() => setOpen(true)}>
        <Send aria-hidden />
        Kirim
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
            <AlertDialogTitle>Kirim barang ke {destination}?</AlertDialogTitle>
            <AlertDialogDescription>
              Setelah dikirim, isi kiriman tidak bisa diubah lagi. {destination} bisa memeriksa
              barang lalu menekan Diterima.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label="Pengantar" htmlFor="dispatch-carrier">
            <Input
              id="dispatch-carrier"
              value={carrier}
              onChange={(event) => setCarrier(event.target.value)}
              placeholder="Nama orang yang membawa barang"
              autoComplete="off"
              className="h-11"
            />
          </Field>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await dispatchShipmentAction(shipmentId, carrier);
                  if (result.ok) {
                    toast.success(`Kiriman ke ${destination} dikirim.`);
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending} pendingLabel="Mengirim...">
                Kirim sekarang
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
