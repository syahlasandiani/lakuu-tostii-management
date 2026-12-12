"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PackageCheck } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { QuantityField } from "@/components/shared/quantity-field";
import { cardClass } from "@/components/shared/section-card";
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
import { receiveShipmentAction } from "@/features/shipments/actions";
import { formatQuantity, formatUnit } from "@/lib/format";
import { resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import { cn } from "@/lib/utils";
import { ButtonStatus } from "@/components/shared/button-status";

type Line = { itemId: number; code: string; name: string; unit: string; quantity: string };

// Admin outlet mencocokkan barang yang diantar dengan daftar kiriman. Jumlah diterima sudah terisi
// sama dengan yang dikirim; cukup ubah barang yang kurang lalu tulis alasannya.
export function ReceiveForm({ shipmentId, items }: { shipmentId: number; items: Line[] }) {
  const router = useRouter();
  const [entries, setEntries] = useState<Record<number, QuantityEntry>>(() =>
    Object.fromEntries(
      items.map((line) => [line.itemId, { text: line.quantity.replace(".", ",") }]),
    ),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Berhasil dan sedang pindah ke daftar kiriman: tombol menampilkan centang.
  const [done, setDone] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const rows = items.map((line) => {
    const result = resolveQuantityEntry(entries[line.itemId], { wholeOnly: line.unit === "pcs" });
    const sent = Number(line.quantity);
    const over = result.kind === "ready" && result.value > sent;
    const short = result.kind === "ready" && result.value < sent ? sent - result.value : 0;
    return { line, result, over, short };
  });
  const shortRows = rows.filter((row) => row.short > 0);

  // Memeriksa isian dulu; bila beres, minta konfirmasi sebelum stok outlet bertambah.
  function submit() {
    setError(null);
    const problem = rows.find((row) => row.result.kind !== "ready" || row.over);
    if (problem) {
      setError(
        problem.over
          ? `${problem.line.name} diterima tidak boleh lebih dari yang dikirim.`
          : `Periksa jumlah diterima untuk ${problem.line.name}.`,
      );
      return;
    }
    if (shortRows.length > 0 && note.trim().length < 3) {
      setError("Ada barang yang diterima kurang. Tulis alasannya.");
      return;
    }
    setConfirming(true);
  }

  function send() {
    startTransition(async () => {
      const result = await receiveShipmentAction(
        shipmentId,
        rows.map((row) => ({
          itemId: row.line.itemId,
          receivedQuantity: row.result.kind === "ready" ? row.result.text : "",
        })),
        shortRows.length > 0 ? note : "",
      );
      if (result.ok) {
        setDone(true);
        toast.success("Kiriman diterima. Lanjutkan dengan tanda tangan penerima.");
        // Ke rincian kiriman, tempat nama dan tanda tangan penerima diisi.
        router.push(`/outlet/shipments/${shipmentId}`);
      } else {
        setConfirming(false);
        setError(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col gap-fib-3">
      <ul className="flex flex-col gap-fib-2">
        {rows.map(({ line, over, short }) => (
          <li
            key={line.itemId}
            className={cn(
              cardClass,
              "flex flex-col gap-fib-2 p-fib-2 sm:flex-row sm:items-center sm:justify-between",
              (over || short > 0) && "ring-warning-strong/50",
            )}
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{line.name}</span>
              <span className="text-sm text-muted-foreground">
                Dikirim {formatQuantity(Number(line.quantity), formatUnit(line.unit))}
              </span>
              {short > 0 ? (
                <span className="text-sm font-medium text-warning">
                  Kurang {formatQuantity(short, formatUnit(line.unit))}
                </span>
              ) : null}
              {over ? (
                <span className="text-sm text-destructive">Melebihi jumlah dikirim</span>
              ) : null}
            </div>
            <div className="flex flex-col gap-1 sm:w-48">
              {/* Label terlihat; nama lengkap untuk pembaca layar ada di aria-label kolomnya. */}
              <span className="text-xs text-muted-foreground" aria-hidden>
                Jumlah diterima
              </span>
              <QuantityField
                id={`received-${line.itemId}`}
                label={`Jumlah ${line.name} yang diterima`}
                unit={line.unit}
                entry={entries[line.itemId]}
                onChange={(entry) =>
                  setEntries((current) => ({ ...current, [line.itemId]: entry }))
                }
              />
            </div>
          </li>
        ))}
      </ul>

      {shortRows.length > 0 ? (
        <Field label="Alasan barang kurang" htmlFor="receipt-note">
          <Input
            id="receipt-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="h-11"
          />
        </Field>
      ) : null}

      <FormError message={error} />
      <AlertDialog open={confirming} onOpenChange={(next) => !pending && setConfirming(next)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terima {rows.length} barang ini?</AlertDialogTitle>
            <AlertDialogDescription>
              {shortRows.length > 0
                ? `${shortRows.length} barang diterima kurang dan akan dilaporkan ke Super Admin. `
                : "Semua barang diterima sesuai jumlah dikirim. "}
              Stok outlet bertambah dan tidak bisa dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Periksa lagi</AlertDialogCancel>
            <Button disabled={pending} onClick={send}>
              <ButtonStatus pending={pending} done={done} icon={<PackageCheck aria-hidden />}>
                Ya, terima
              </ButtonStatus>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button
        // HP: selebar layar supaya mudah ditekan; laptop: lebar biasa, rata kanan seperti tombol simpan lain.
        className={cn("h-12 text-base sm:self-end sm:px-fib-4", done && "disabled:opacity-100")}
        disabled={pending || done}
        onClick={submit}
      >
        <ButtonStatus pending={false} done={done} icon={<PackageCheck aria-hidden />}>
          Diterima
        </ButtonStatus>
      </Button>
    </div>
  );
}
