"use client";

import { useActionState } from "react";

import { FormError } from "@/components/shared/form-error";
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

type FormAction = (previous: ActionResult | null, form: FormData) => Promise<ActionResult>;

type FormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  action: FormAction;
  submitLabel: string;
  children: React.ReactNode;
};

// Jendela berisi form yang dikirim ke Server Action. Tertutup sendiri bila berhasil.
function DialogForm({
  action,
  submitLabel,
  children,
  onDone,
}: Pick<FormDialogProps, "action" | "submitLabel" | "children"> & { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(
    async (previous, form) => {
      const result = await action(previous, form);
      if (result.ok) onDone();
      return result;
    },
    null,
  );

  return (
    <form action={formAction} className="flex flex-col gap-fib-3">
      {children}
      <FormError message={state && !state.ok ? state.message : null} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-11 px-fib-2" onClick={onDone}>
          Batal
        </Button>
        <Button type="submit" className="h-11 px-fib-3" disabled={pending}>
          {pending ? "Menyimpan..." : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function FormDialog({ open, onOpenChange, title, description, ...form }: FormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto p-fib-3 sm:max-w-lg">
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
