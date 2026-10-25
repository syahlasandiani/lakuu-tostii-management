"use client";

import { useActionState, useMemo, useState, startTransition } from "react";
import { ArrowRight, Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { ItemCombobox } from "@/components/shared/item-combobox";
import { Select } from "@/components/shared/select";
import { QuantityField } from "@/components/shared/quantity-field";
import { SectionCard } from "@/components/shared/section-card";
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
import { saveShipmentAction } from "@/features/shipments/actions";
import { formatQuantity, formatUnit } from "@/lib/format";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import type { ActionResult } from "@/server/errors";
import type { ShipmentDetail, ShipmentFormOptions } from "@/server/services/shipment-queries";

type ItemRow = { key: string; itemId: string; quantity: QuantityEntry };

type ShipmentFormProps = {
  options: ShipmentFormOptions;
  initial: ShipmentDetail | null;
  today: string;
};

// Kunci baris yang ditambahkan setelah halaman tampil. Baris awal memakai kunci tetap menurut
// urutannya, supaya hasil render server dan peramban sama (tanpa galat hydration).
let counter = 0;
const nextKey = () => `row-${++counter}`;
const newRow = (): ItemRow => ({ key: nextKey(), itemId: "", quantity: emptyQuantityEntry });

export function ShipmentForm({ options, initial, today }: ShipmentFormProps) {
  const [date, setDate] = useState(initial?.date ?? today);
  const [toWarehouseId, setToWarehouseId] = useState(String(initial?.toWarehouseId ?? ""));
  const [note, setNote] = useState(initial?.note ?? "");
  const [items, setItems] = useState<ItemRow[]>(
    initial?.items.map((line, index) => ({
      key: `item-${index}`,
      itemId: String(line.itemId),
      quantity: { text: line.quantity.replace(".", ",") },
    })) ?? [{ ...newRow(), key: "item-0" }],
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(
    saveShipmentAction,
    null,
  );

  const itemById = useMemo(
    () => new Map(options.items.map((item) => [String(item.id), item])),
    [options.items],
  );
  const destination = options.outlets.find((outlet) => String(outlet.id) === toWarehouseId);
  // Saat mengubah, jumlah lama dikembalikan dulu ke stok Pusat untuk panduan "tersedia".
  const previousQuantity = useMemo(
    () => new Map(initial?.items.map((line) => [String(line.itemId), Number(line.quantity)]) ?? []),
    [initial],
  );

  function updateRow(key: string, patch: Partial<ItemRow>) {
    setItems((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function check(): string | null {
    if (!toWarehouseId) return "Pilih outlet tujuan.";
    if (date > today) return "Tanggal tidak boleh lebih dari hari ini.";
    const used = new Set<string>();
    for (const [index, row] of items.entries()) {
      if (!row.itemId) return `Pilih barang di baris ${index + 1}.`;
      if (used.has(row.itemId)) return `Barang di baris ${index + 1} sudah ada di baris lain.`;
      used.add(row.itemId);
      const quantity = resolveQuantityEntry(row.quantity);
      if (quantity.kind === "invalid") return `Baris ${index + 1}: ${quantity.message}`;
      if (quantity.kind !== "ready" || quantity.value <= 0)
        return `Jumlah di baris ${index + 1} harus lebih dari 0.`;
    }
    return null;
  }

  function submit() {
    const form = new FormData();
    if (initial) form.set("shipmentId", String(initial.id));
    form.set("date", date);
    form.set("toWarehouseId", toWarehouseId);
    form.set("note", note);
    for (const row of items) {
      const quantity = resolveQuantityEntry(row.quantity);
      form.append("itemId", row.itemId);
      form.append("quantity", quantity.kind === "ready" ? quantity.text : "");
    }
    setConfirming(false);
    startTransition(() => formAction(form));
  }

  return (
    <>
      <SectionCard title="Tujuan">
        <div className="grid gap-fib-2 md:grid-cols-3">
          <Field label="Tanggal kirim" htmlFor="shipment-date">
            <Input
              id="shipment-date"
              type="date"
              value={date}
              max={today}
              onChange={(event) => setDate(event.target.value)}
              className="h-11"
            />
          </Field>
          <Field label="Outlet tujuan" htmlFor="shipment-destination">
            <Select
              id="shipment-destination"
              value={toWarehouseId}
              onChange={(event) => {
                setToWarehouseId(event.target.value);
                // Barang yang tidak terdaftar di outlet baru dikosongkan.
                setItems((current) =>
                  current.map((row) =>
                    row.itemId &&
                    !itemById.get(row.itemId)?.warehouseIds.includes(Number(event.target.value))
                      ? { ...row, itemId: "" }
                      : row,
                  ),
                );
              }}
            >
              <option value="" disabled>
                Pilih outlet
              </option>
              {options.outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Catatan (opsional)" htmlFor="shipment-note">
            <Input
              id="shipment-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              autoComplete="off"
              className="h-11"
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="Barang dari Pusat">
        <div
          className="hidden grid-cols-[minmax(0,1.6fr)_10rem_14rem_auto] gap-fib-2 text-sm font-medium md:grid"
          aria-hidden
        >
          <span>Barang</span>
          <span>Tersedia di Pusat</span>
          <span>Jumlah kirim</span>
          <span className="w-11" />
        </div>
        <ul className="flex flex-col gap-fib-2 md:gap-fib-1">
          {items.map((row, index) => {
            const item = itemById.get(row.itemId);
            const available = item
              ? Number(item.centralStock) + (previousQuantity.get(row.itemId) ?? 0)
              : null;
            const quantity = resolveQuantityEntry(row.quantity);
            const over =
              available !== null && quantity.kind === "ready" && quantity.value > available;
            return (
              <li
                key={row.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-fib-1 max-md:border-b max-md:pb-fib-2 md:grid-cols-[minmax(0,1.6fr)_10rem_14rem_auto] md:gap-fib-2"
              >
                <ItemCombobox
                  aria-label={`Barang baris ${index + 1}`}
                  value={row.itemId}
                  disabled={!toWarehouseId}
                  placeholder={toWarehouseId ? "Cari nama atau kode barang" : "Pilih outlet dulu"}
                  options={options.items
                    .filter((option) => option.warehouseIds.includes(Number(toWarehouseId)))
                    .map((option) => ({
                      value: String(option.id),
                      label: option.name,
                      hint: `${option.code} · ${formatUnit(option.unit)}`,
                      keywords: option.code,
                    }))}
                  onChange={(itemId) => updateRow(row.key, { itemId })}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="size-11 md:order-last"
                  aria-label={`Hapus barang baris ${index + 1}`}
                  disabled={items.length === 1}
                  onClick={() =>
                    setItems((current) => current.filter((other) => other.key !== row.key))
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
                <p className="col-span-2 text-sm text-muted-foreground md:col-span-1 md:flex md:h-11 md:items-center md:text-foreground">
                  <span className="md:hidden">Tersedia di Pusat: </span>
                  {available === null ? "-" : formatQuantity(available, formatUnit(item!.unit))}
                </p>
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1">
                  <QuantityField
                    id={`shipment-quantity-${row.key}`}
                    label={`Jumlah baris ${index + 1}`}
                    entry={row.quantity}
                    unit={item?.unit ?? ""}
                    disabled={!item}
                    onChange={(entry) => updateRow(row.key, { quantity: entry })}
                  />
                  {over ? (
                    <p className="flex items-center gap-1 text-xs text-amber-700">
                      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                      Melebihi stok Pusat hari ini
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start px-fib-2"
          disabled={!toWarehouseId}
          onClick={() => setItems((current) => [...current, newRow()])}
        >
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </SectionCard>

      <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-2 rounded-xl bg-card p-fib-2 shadow-lg ring-1 ring-black/10 lg:bottom-fib-2">
        <FormError message={localError ?? (state && !state.ok ? state.message : null)} />
        <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 px-fib-1 text-sm">
            Pusat <ArrowRight className="size-4 text-muted-foreground" aria-hidden />{" "}
            {destination?.name ?? "outlet"}
            <span className="text-muted-foreground">
              · {items.filter((row) => row.itemId).length} barang
            </span>
          </p>
          <Button
            className="h-11 px-fib-3"
            disabled={pending}
            onClick={() => {
              const problem = check();
              setLocalError(problem);
              if (problem) {
                toast.error(problem);
              } else {
                setConfirming(true);
              }
            }}
          >
            {pending ? "Menyimpan..." : initial ? "Simpan perubahan" : "Kirim barang"}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kirim ke {destination?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Stok langsung berpindah dari Pusat ke {destination?.name}, tanpa konfirmasi terima
              dari outlet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc pl-fib-3 text-sm">
            {items.map((row) => {
              const item = itemById.get(row.itemId);
              const quantity = resolveQuantityEntry(row.quantity);
              return (
                <li key={row.key}>
                  {item?.name}{" "}
                  {quantity.kind === "ready"
                    ? formatQuantity(quantity.value, formatUnit(item?.unit ?? ""))
                    : ""}
                </li>
              );
            })}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button onClick={submit}>Ya, kirim</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
