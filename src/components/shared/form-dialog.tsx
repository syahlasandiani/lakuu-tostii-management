"use client";

import { useActionState } from "react";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { FieldErrorsProvider, useRequiredFields } from "@/components/shared/required-fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/server/errors";
import { ButtonStatus } from "@/components/shared/button-status";

// Hasil sebelumnya tidak dipakai di sini; tiap action punya bentuk data sendiri.
type FormAction<T> = (previous: never, form: FormData) => Promise<ActionResult<T>>;

type FormDialogProps<T> = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  action: FormAction<T>;
  submitLabel: string;
  children: React.ReactNode;
  // Dipanggil dengan data hasil action sebelum jendela tertutup.
  onSuccess?: (data: T) => void;
  // Notifikasi singkat setelah berhasil, misalnya "Barang disimpan."
  successMessage?: string;
};

// Jendela berisi form yang dikirim ke Server Action. Tertutup sendiri bila berhasil.
function DialogForm<T>({
  action,
  submitLabel,
  children,
  onSuccess,
  successMessage,
  onDone,
}: Pick<
  FormDialogProps<T>,
  "action" | "submitLabel" | "children" | "onSuccess" | "successMessage"
> & {
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<ActionResult<T> | null, FormData>(
    async (previous, form) => {
      const result = await action(previous as never, form);
      if (result.ok) {
        onSuccess?.(result.data);
        if (successMessage) toast.success(successMessage);
        onDone();
      } else {
        toast.error(result.message);
      }
      return result;
    },
    null,
  );

  const required = useRequiredFields();

  return (
    <form action={formAction} className="flex flex-col gap-fib-3" {...required.formProps}>
      <FieldErrorsProvider errors={required.errors}>{children}</FieldErrorsProvider>
      <FormError message={state && !state.ok ? state.message : null} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-11 px-fib-2" onClick={onDone}>
          Kembali
        </Button>
        <Button type="submit" className="h-11 px-fib-3" disabled={pending}>
          <ButtonStatus pending={pending}>{submitLabel}</ButtonStatus>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function FormDialog<T>({
  open,
  onOpenChange,
  title,
  description,
  ...form
}: FormDialogProps<T>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {/* Dipasang ulang setiap dibuka supaya isian dan pesan galat lama tidak tersisa. */}
        {open ? <DialogForm {...form} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
