"use client";

import { useMemo, useState, useTransition } from "react";
import { Plus, Target, Trash2 } from "lucide-react";

import { actionBarClass } from "@/components/shared/action-bar";
import { ButtonStatus } from "@/components/shared/button-status";
import { Field } from "@/components/shared/field";
import { FieldError } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import { ItemCombobox } from "@/components/shared/item-combobox";
import { useFocusAfterRender } from "@/components/shared/use-focus-after-render";
import { QuantityField } from "@/components/shared/quantity-field";
import { SectionCard } from "@/components/shared/section-card";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createStockRequestAction } from "@/features/requests/actions";
import { formatDateKey, formatQuantity, formatUnit } from "@/lib/format";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import { cn } from "@/lib/utils";
import type { RequestFormItem } from "@/server/services/stock-request-queries";

type ItemRow = { key: string; itemId: string; quantity: QuantityEntry };

type Problem = { id: string; message: string };

// Id kolom per baris, dipakai untuk penanda galat dan lompatan fokus.
const fieldId = {
  item: (key: string) => `request-item-${key}`,
  quantity: (key: string) => `request-quantity-${key}`,
};

// Kunci baris yang ditambahkan setelah halaman tampil; baris pertama memakai kunci tetap supaya
// hasil render server dan peramban sama.
let counter = 0;
const newRow = (): ItemRow => ({
  key: `row-${++counter}`,
  itemId: "",
  quantity: emptyQuantityEntry,
});

// Form permintaan stok admin outlet: barang dan jumlah yang dibutuhkan, dengan stok outlet sekarang
// sebagai panduan. Stok Gudang Pusat tidak ditampilkan; Super Admin yang menyesuaikan. Barang yang
// punya target stok mendapat saran jumlah (target − stok): terisi otomatis saat barang dipilih, dan
// "Isi sesuai target" menambahkan semua barang yang masih di bawah target.
export function RequestForm({
  items: options,
  outlet,
  today,
  requester,
}: {
  items: RequestFormItem[];
  outlet: string;
  // Tanggal permintaan (hari ini) dan nama admin yang meminta, untuk bagian Data permintaan.
  today: string;
  requester: string;
}) {
  const [rows, setRows] = useState<ItemRow[]>([{ ...newRow(), key: "item-0" }]);
  const [note, setNote] = useState("");
  // Galat dari server (misalnya barang sudah tidak aktif). Galat isian tampil di kolomnya sendiri.
  const [error, setError] = useState<string | null>(null);
  // Sesudah tombol ditekan sekali, galat tampil di kolomnya dan hilang begitu kolomnya diperbaiki.
  const [attempted, setAttempted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const focusAfterRender = useFocusAfterRender();

  // Setelah baris dihapus, fokus pindah ke baris penggantinya (atau baris sebelumnya).
  function removeRow(index: number) {
    const neighbor = rows[index + 1] ?? rows[index - 1];
    if (neighbor) focusAfterRender(fieldId.item(neighbor.key), "request-add-item");
    setRows((current) => current.filter((_, other) => other !== index));
  }

  function addRow() {
    const row = newRow();
    focusAfterRender(fieldId.item(row.key));
    setRows((current) => [...current, row]);
  }

  const itemById = useMemo(
    () => new Map(options.map((item) => [String(item.id), item])),
    [options],
  );

  function updateRow(key: string, patch: Partial<ItemRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  const toText = (value: string) => value.replace(".", ",");
  const belowTarget = options.filter((item) => item.suggestion !== null);

  // Barang di bawah target yang belum ada di daftar ditambahkan dengan jumlah saran; baris kosong
  // dipakai lebih dulu.
  function fillFromTargets() {
    setRows((current) => {
      const used = new Set(current.map((row) => row.itemId).filter(Boolean));
      const additions = belowTarget
        .filter((item) => !used.has(String(item.id)))
        .map((item) => ({
          ...newRow(),
          itemId: String(item.id),
          quantity: { text: toText(item.suggestion!) },
        }));
      const kept = current.filter((row) => row.itemId);
      const next = [...kept, ...additions];
      return next.length > 0 ? next : current;
    });
  }

  // Semua galat dikumpulkan sekaligus, urut sesuai letak kolomnya di halaman.
  function check(): Problem[] {
    const problems: Problem[] = [];
    const used = new Set<string>();
    for (const row of rows) {
      if (!row.itemId) {
        problems.push({ id: fieldId.item(row.key), message: "Pilih barang." });
        continue;
      }
      if (used.has(row.itemId))
        problems.push({
          id: fieldId.item(row.key),
          message: "Barang ini sudah ada di baris lain.",
        });
      used.add(row.itemId);
      const quantity = resolveQuantityEntry(row.quantity, {
        wholeOnly: itemById.get(row.itemId)?.unit === "pcs",
      });
      if (quantity.kind === "invalid")
        problems.push({ id: fieldId.quantity(row.key), message: quantity.message });
      else if (quantity.kind !== "ready" || quantity.value <= 0)
        problems.push({ id: fieldId.quantity(row.key), message: "Isi jumlah lebih dari 0." });
    }
    return problems;
  }

  const problems = attempted ? check() : [];
  const errorOf = (id: string) => problems.find((problem) => problem.id === id)?.message;

  // Membawa ke kolom salah pertama.
  function focusProblem(problem: Problem | undefined) {
    if (!problem) return;
    const element = document.getElementById(problem.id);
    element?.scrollIntoView({ block: "center" });
    element?.focus({ preventScroll: true });
  }

  function handleSend() {
    setAttempted(true);
    const found = check();
    if (found.length > 0) focusProblem(found[0]);
    else setConfirming(true);
  }

  function submit() {
    setConfirming(false);
    startTransition(async () => {
      const result = await createStockRequestAction(
        rows.map((row) => {
          const quantity = resolveQuantityEntry(row.quantity);
          return {
            itemId: Number(row.itemId),
            quantity: quantity.kind === "ready" ? quantity.text : "",
          };
        }),
        note,
      );
      // Bila berhasil, aksi langsung pindah ke halaman rincian permintaan.
      if (result && !result.ok) setError(result.message);
    });
  }

  const filled = rows.filter((row) => row.itemId).length;

  // Kolom yang terisi otomatis: hanya dibaca, tampil seperti kolom isian supaya formnya rapi.
  const fixedField = (id: string, label: string, value: string) => (
    <Field label={label} htmlFor={id}>
      <Input id={id} value={value} readOnly tabIndex={-1} className="h-11 bg-surface" />
    </Field>
  );

  return (
    <>
      {/* Data permintaan, seperti kepala dokumen: tanggal, outlet, peminta, dan catatan. */}
      <SectionCard title="Data permintaan">
        <div className="grid gap-fib-2 md:grid-cols-2 xl:grid-cols-4">
          {fixedField("request-date", "Tanggal permintaan", formatDateKey(today))}
          {fixedField("request-outlet", "Outlet", outlet)}
          {fixedField("request-by", "Diminta oleh", requester)}
          <Field label="Catatan" htmlFor="request-note">
            <Input
              id="request-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              autoComplete="off"
              maxLength={300}
              className="h-11"
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard
        title="Barang yang diminta"
        action={
          belowTarget.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="h-11 px-fib-2"
              onClick={fillFromTargets}
            >
              <Target aria-hidden />
              Isi sesuai target ({belowTarget.length})
            </Button>
          ) : null
        }
      >
        <div
          className="hidden grid-cols-[minmax(0,1.6fr)_10rem_14rem_auto] gap-fib-2 text-sm font-medium md:grid"
          aria-hidden
        >
          <span>Barang</span>
          <span>Stok {outlet} sekarang</span>
          <span>Jumlah diminta</span>
          <span className="w-11" />
        </div>
        <ul className="flex flex-col gap-fib-2 md:gap-fib-1">
          {rows.map((row, index) => {
            const item = itemById.get(row.itemId);
            // Barang yang sudah dipilih di baris lain tidak ditawarkan lagi.
            const chosenElsewhere = new Set(
              rows.filter((other) => other.key !== row.key).map((other) => other.itemId),
            );
            const itemError = errorOf(fieldId.item(row.key));
            return (
              <li
                key={row.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-fib-1 md:grid-cols-[minmax(0,1.6fr)_10rem_14rem_auto] md:gap-fib-2"
              >
                <div className="flex flex-col gap-1">
                  <ItemCombobox
                    id={fieldId.item(row.key)}
                    invalid={Boolean(itemError)}
                    aria-describedby={itemError ? `${fieldId.item(row.key)}-error` : undefined}
                    aria-label={`Barang baris ${index + 1}`}
                    value={row.itemId}
                    placeholder="Cari nama atau kode barang"
                    options={options
                      .filter((option) => !chosenElsewhere.has(String(option.id)))
                      .map((option) => ({
                        value: String(option.id),
                        label: option.name,
                        hint: `${option.code} · ${formatUnit(option.unit)}`,
                        keywords: option.code,
                      }))}
                    onChange={(itemId) => {
                      // Jumlah yang masih kosong diisi saran (target − stok) bila ada.
                      const suggestion = itemById.get(itemId)?.suggestion;
                      updateRow(row.key, {
                        itemId,
                        ...(row.quantity.text.trim() === "" && suggestion
                          ? { quantity: { text: toText(suggestion) } }
                          : {}),
                      });
                    }}
                  />
                  <FieldError id={fieldId.item(row.key)} message={itemError} />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="size-11 md:order-last"
                  aria-label={`Hapus barang baris ${index + 1}`}
                  disabled={rows.length === 1}
                  onClick={() => removeRow(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
                <p className="col-span-2 text-sm text-muted-foreground md:col-span-1 md:flex md:min-h-11 md:flex-col md:justify-center md:text-foreground">
                  <span>
                    {item ? formatQuantity(Number(item.stock), formatUnit(item.unit)) : "–"}
                  </span>
                  {item?.target ? (
                    <span className="text-xs text-muted-foreground">
                      {" "}
                      Target {formatQuantity(Number(item.target), formatUnit(item.unit))}
                    </span>
                  ) : null}
                </p>
                <div className="col-span-2 md:col-span-1">
                  <QuantityField
                    id={fieldId.quantity(row.key)}
                    error={errorOf(fieldId.quantity(row.key))}
                    label={`Jumlah baris ${index + 1}`}
                    entry={row.quantity}
                    unit={item?.unit ?? ""}
                    disabled={!item}
                    onChange={(entry) => updateRow(row.key, { quantity: entry })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <Button
          id="request-add-item"
          type="button"
          variant="outline"
          className="h-11 self-start px-fib-2"
          onClick={addRow}
        >
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </SectionCard>

      <div className={cn(actionBarClass, "flex flex-col gap-fib-2")}>
        <FormError message={error} />
        <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{filled} barang diminta</p>
          <div className="flex items-center gap-fib-3">
            {problems.length > 0 ? (
              <button
                type="button"
                onClick={() => focusProblem(problems[0])}
                className="rounded-sm text-sm font-medium text-destructive underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {problems.length} isian perlu diperbaiki
              </button>
            ) : null}
            <Button className="h-11 px-fib-3" disabled={pending} onClick={handleSend}>
              <ButtonStatus pending={pending} pendingLabel="Mengirim...">
                Kirim permintaan
              </ButtonStatus>
            </Button>
          </div>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kirim permintaan ke Super Admin?</AlertDialogTitle>
          </AlertDialogHeader>
          <ul className="list-disc pl-fib-3 text-sm">
            {rows.map((row) => {
              const item = itemById.get(row.itemId);
              const quantity = resolveQuantityEntry(row.quantity);
              return (
                <li key={row.key}>
                  {item?.name} ·{" "}
                  {quantity.kind === "ready"
                    ? formatQuantity(quantity.value, formatUnit(item?.unit ?? ""))
                    : ""}
                </li>
              );
            })}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button onClick={submit}>Ya, kirim</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
