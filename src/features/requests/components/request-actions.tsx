"use client";

import { useState, useTransition } from "react";
import { Ban, X } from "lucide-react";
import { toast } from "sonner";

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
import { cancelStockRequestAction, rejectStockRequestAction } from "@/features/requests/actions";

// Super Admin menolak permintaan. Alasan wajib dan tampil di layar outlet.
export function RejectRequestButton({ requestId, outlet }: { requestId: number; outlet: string }) {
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
        Tolak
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
            <AlertDialogTitle>Tolak permintaan {outlet}?</AlertDialogTitle>
            <AlertDialogDescription>
              Tidak ada barang yang dikirim. Alasannya terlihat oleh admin {outlet}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field label="Alasan penolakan" htmlFor="reject-reason">
            <Input
              id="reject-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Misalnya stok Pusat sedang kosong"
              maxLength={300}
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
                  const result = await rejectStockRequestAction(requestId, reason);
                  if (result.ok) {
                    toast.success("Permintaan ditolak.");
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending} pendingLabel="Menolak...">
                Tolak permintaan
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// Admin outlet membatalkan permintaan yang belum diputuskan.
export function CancelRequestButton({ requestId }: { requestId: number }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button
        variant="outline"
        className="h-11 px-fib-2 text-destructive"
        onClick={() => setOpen(true)}
      >
        <X aria-hidden />
        Batalkan permintaan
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
            <AlertDialogTitle>Batalkan permintaan ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Super Admin tidak akan memprosesnya. Bila masih butuh barang, buat permintaan baru.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Tidak</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await cancelStockRequestAction(requestId);
                  if (result.ok) {
                    toast.success("Permintaan dibatalkan.");
                    setOpen(false);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending} pendingLabel="Membatalkan...">
                Ya, batalkan
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
