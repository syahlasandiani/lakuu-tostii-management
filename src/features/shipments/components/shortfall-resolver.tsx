"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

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
import { resolveShortfallAction } from "@/features/shipments/actions";
import { ButtonStatus } from "@/components/shared/button-status";

type Choice = "returned" | "lost";

const choiceText: Record<Choice, { button: string; title: string }> = {
  returned: { button: "Kembali ke Pusat", title: "Bawa kembali ke Gudang Pusat?" },
  lost: { button: "Catat hilang", title: "Catat sebagai hilang atau rusak?" },
};

// Akibatnya pada stok. Selisih sudah tidak tercatat di gudang mana pun (keluar dari Pusat saat
// dikirim, atau dari pembelian langsung), jadi aturannya sama untuk semua kiriman.
const effect: Record<Choice, string> = {
  returned: "Stok Gudang Pusat bertambah hari ini.",
  lost: "Stok tidak berubah. Alasan wajib diisi.",
};

// Keputusan Super Admin untuk satu barang yang diterima kurang. Tidak bisa diubah setelah disimpan.
export function ShortfallResolver({
  shipmentItemId,
  itemName,
  shortfallLabel,
}: {
  shipmentItemId: number;
  itemName: string;
  shortfallLabel: string;
}) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const text = choice ? choiceText[choice] : null;

  return (
    <>
      <div className="flex flex-wrap gap-fib-1">
        <Button variant="outline" className="h-10" onClick={() => setChoice("returned")}>
          {choiceText.returned.button}
        </Button>
        <Button
          variant="outline"
          className="h-10 text-destructive"
          onClick={() => setChoice("lost")}
        >
          {choiceText.lost.button}
        </Button>
      </div>
      <AlertDialog
        open={choice !== null}
        onOpenChange={(open) => {
          if (!open) {
            setChoice(null);
            setError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{text?.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {itemName} kurang {shortfallLabel}. {choice ? effect[choice] : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field
            label={choice === "lost" ? "Alasan" : "Catatan (boleh kosong)"}
            htmlFor={`shortfall-note-${shipmentItemId}`}
          >
            <Input
              id={`shortfall-note-${shipmentItemId}`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={choice === "lost" ? "Misalnya botol pecah di jalan" : ""}
              className="h-11"
            />
          </Field>
          <FormError message={error} />
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button
              variant={choice === "lost" ? "destructive" : "default"}
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  if (!choice) return;
                  const result = await resolveShortfallAction(shipmentItemId, choice, note);
                  if (result.ok) {
                    toast.success("Keputusan selisih tersimpan.");
                    setChoice(null);
                  } else setError(result.message);
                })
              }
            >
              <ButtonStatus pending={pending}>Simpan keputusan</ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
