"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";

import { ButtonStatus } from "@/components/shared/button-status";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SwitchField } from "@/components/shared/switch-field";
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
import { SignaturePad } from "@/features/shipments/components/receipt-signature";
import { cn } from "@/lib/utils";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Tombol Kirim: kiriman yang sudah disiapkan diberangkatkan ke outlet. Pengirim dan pengantar wajib
// menandatangani dulu; bila pengirim mengantar sendiri, cukup satu tanda tangan. Setelah ini isinya
// terkunci dan outlet bisa menekan Diterima.
export function DispatchShipmentButton({
  shipmentId,
  destination,
  carrierName,
  senderName,
}: {
  shipmentId: number;
  destination: string;
  carrierName: string | null;
  senderName: string;
}) {
  const [open, setOpen] = useState(false);
  const [sender, setSender] = useState(senderName);
  const [senderSignature, setSenderSignature] = useState<string | null>(null);
  const [selfDelivered, setSelfDelivered] = useState(!carrierName || same(carrierName, senderName));
  const [carrier, setCarrier] = useState(carrierName ?? "");
  const [carrierSignature, setCarrierSignature] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ready =
    sender.trim().length >= 2 &&
    senderSignature !== null &&
    (selfDelivered || (carrier.trim().length >= 2 && carrierSignature !== null));

  function reset() {
    setSenderSignature(null);
    setCarrierSignature(null);
    setError(null);
  }

  return (
    <>
      <Button className="h-11 px-fib-3" onClick={() => setOpen(true)}>
        <Send aria-hidden />
        Kirim
      </Button>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          if (!next) reset();
        }}
      >
        <AlertDialogContent className={cn(!selfDelivered && "sm:max-w-2xl")}>
          <AlertDialogHeader>
            <AlertDialogTitle>Kirim barang ke {destination}?</AlertDialogTitle>
            <AlertDialogDescription>
              Setelah dikirim, isi kiriman tidak bisa diubah lagi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <SwitchField
            label="Pengirim mengantar sendiri"
            checked={selfDelivered}
            onChange={setSelfDelivered}
          />
          <div className={cn("grid gap-fib-3", !selfDelivered && "sm:grid-cols-2")}>
            <div className="flex flex-col gap-fib-1">
              <Field label="Nama pengirim" htmlFor="dispatch-sender">
                <Input
                  id="dispatch-sender"
                  value={sender}
                  onChange={(event) => setSender(event.target.value)}
                  autoComplete="off"
                  maxLength={80}
                  className="h-11"
                />
              </Field>
              <SignaturePad who="pengirim" className="h-32" onChange={setSenderSignature} />
            </div>
            {selfDelivered ? null : (
              <div className="flex flex-col gap-fib-1">
                <Field label="Nama pengantar" htmlFor="dispatch-carrier">
                  <Input
                    id="dispatch-carrier"
                    value={carrier}
                    onChange={(event) => setCarrier(event.target.value)}
                    autoComplete="off"
                    maxLength={80}
                    className="h-11"
                  />
                </Field>
                <SignaturePad who="pengantar" className="h-32" onChange={setCarrierSignature} />
              </div>
            )}
          </div>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Kembali</AlertDialogCancel>
            <Button
              disabled={pending || !ready}
              onClick={() =>
                startTransition(async () => {
                  const result = await dispatchShipmentAction(
                    shipmentId,
                    { name: sender, signature: senderSignature ?? "" },
                    selfDelivered ? null : { name: carrier, signature: carrierSignature ?? "" },
                  );
                  if (result.ok) {
                    toast.success(`Kiriman ke ${destination} dikirim.`);
                    setOpen(false);
                    reset();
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
