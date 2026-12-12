"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PackageCheck } from "lucide-react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { QuantityField } from "@/components/shared/quantity-field";
import { cardClass, SectionCard } from "@/components/shared/section-card";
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
import { SignaturePad } from "@/features/shipments/components/receipt-signature";
import { formatPersonName } from "@/lib/person-name";
import { formatQuantity, formatUnit } from "@/lib/format";
import { resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import { cn } from "@/lib/utils";
import { ButtonStatus } from "@/components/shared/button-status";

type Line = { itemId: number; code: string; name: string; unit: string; quantity: string };

// Admin outlet mencocokkan barang yang diantar dengan daftar kiriman. Jumlah diterima sudah terisi
// sama dengan yang dikirim; cukup ubah barang yang kurang lalu tulis alasannya. Orang yang menerima
// barang menulis nama dan tanda tangan sebelum Diterima, supaya stok tidak bertambah tanpa arsip.
export function ReceiveForm({ shipmentId, items }: { shipmentId: number; items: Line[] }) {
  const router = useRouter();
  const [entries, setEntries] = useState<Record<number, QuantityEntry>>(() =>
    Object.fromEntries(
      items.map((line) => [line.itemId, { text: line.quantity.replace(".", ",") }]),
    ),
  );
  const [note, setNote] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Berhasil dan halaman sedang dimuat ulang: tombol menampilkan centang.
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
    if (receiverName.trim().length < 2) {
      setError("Isi nama penerima.");
      document.getElementById("receiver-name")?.focus();
      return;
    }
    if (!signature) {
      setError("Tanda tangani dulu di kotak yang tersedia.");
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
        { name: receiverName, signature: signature ?? "" },
      );
      if (result.ok) {
        setDone(true);
        toast.success("Kiriman diterima.");
        // Halaman yang sama menampilkan hasil penerimaan dan arsip tanda tangannya.
        router.refresh();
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
              "flex items-center justify-between gap-fib-2 p-fib-2",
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
            <div className="flex w-48 flex-col gap-1">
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

      <SectionCard title="Penerima">
        <Field label="Nama penerima" htmlFor="receiver-name" className="max-w-sm">
          <Input
            id="receiver-name"
            value={receiverName}
            onChange={(event) => setReceiverName(event.target.value)}
            autoComplete="off"
            maxLength={80}
            className="h-11"
          />
        </Field>
        <SignaturePad onChange={setSignature} />
      </SectionCard>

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
          <p className="text-sm">
            Diterima oleh <span className="font-medium">{formatPersonName(receiverName)}</span>
          </p>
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
        className={cn("h-12 self-end px-fib-4 text-base", done && "disabled:opacity-100")}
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
