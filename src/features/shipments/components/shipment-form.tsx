"use client";

import { useActionState, useMemo, useState, startTransition } from "react";
import { toast } from "sonner";
import { ArrowRight, Plus, Trash2 } from "lucide-react";

import { formatPersonName } from "@/lib/person-name";
import { cn } from "@/lib/utils";
import { actionBarClass } from "@/components/shared/action-bar";
import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import { ItemCombobox } from "@/components/shared/item-combobox";
import { useFocusAfterRender } from "@/components/shared/use-focus-after-render";
import { LeaveGuard } from "@/components/shared/leave-guard";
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
import type { RequestForShipment } from "@/server/services/stock-request-queries";
import { ButtonStatus } from "@/components/shared/button-status";

// live: galat yang tampil sejak diketik (jumlah melebihi stok Pusat), tidak menunggu tombol ditekan.
type Problem = { id: string; message: string; live?: boolean };

// Id kolom per baris, dipakai untuk penanda galat dan lompatan fokus.
const fieldId = {
  item: (key: string) => `shipment-item-${key}`,
  quantity: (key: string) => `shipment-quantity-${key}`,
};

type ItemRow = { key: string; itemId: string; quantity: QuantityEntry };

type ShipmentFormProps = {
  options: ShipmentFormOptions;
  initial: ShipmentDetail | null;
  today: string;
  // Kiriman baru untuk memenuhi permintaan outlet: outlet tujuan terkunci, barang terisi dari
  // permintaan dan jumlahnya sebanyak yang bisa dikirim Pusat (boleh dikurangi; 0 = tidak dikirim).
  request?: RequestForShipment | null;
};

// Kunci baris yang ditambahkan setelah halaman tampil. Baris awal memakai kunci tetap menurut
// urutannya, supaya hasil render server dan peramban sama (tanpa galat hydration).
let counter = 0;
const nextKey = () => `row-${++counter}`;
const newRow = (): ItemRow => ({ key: nextKey(), itemId: "", quantity: emptyQuantityEntry });

// Jumlah awal untuk barang permintaan: yang diminta, atau sisa stok Pusat bila lebih sedikit.
function startingQuantity(requested: string, centralStock: string | undefined) {
  const available = Math.max(Number(centralStock ?? 0), 0);
  return Number(requested) <= available ? requested : String(available);
}

export function ShipmentForm({ options, initial, today, request = null }: ShipmentFormProps) {
  const [date, setDate] = useState(initial?.date ?? today);
  const [toWarehouseId, setToWarehouseId] = useState(
    String(initial?.toWarehouseId ?? request?.warehouseId ?? ""),
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [carrierName, setCarrierName] = useState(initial?.carrierName ?? "");
  const [items, setItems] = useState<ItemRow[]>(() => {
    const lines = initial?.items ?? request?.items;
    if (!lines) return [{ ...newRow(), key: "item-0" }];
    return lines.map((line, index) => {
      const text = initial
        ? line.quantity
        : startingQuantity(
            line.quantity,
            options.items.find((item) => item.id === line.itemId)?.centralStock,
          );
      return {
        key: `item-${index}`,
        itemId: String(line.itemId),
        quantity: { text: text.replace(".", ",") },
      };
    });
  });
  // Isian dibandingkan dengan keadaan saat halaman dibuka: bila berbeda, meninggalkan halaman
  // meminta konfirmasi supaya isian tidak hilang tanpa sengaja.
  const snapshot = JSON.stringify({
    date,
    toWarehouseId,
    note,
    carrierName,
    items: items.map((row) => [row.itemId, row.quantity.text]),
  });
  const [initialSnapshot] = useState(snapshot);
  const dirty = snapshot !== initialSnapshot;
  // Sesudah tombol ditekan sekali, galat tampil di kolomnya dan hilang begitu kolomnya diperbaiki.
  const [attempted, setAttempted] = useState(false);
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
  // Saat mengubah, jumlah lama kiriman ini sudah keluar dari stok Pusat, jadi dihitung tersedia lagi.
  const previousQuantity = useMemo(
    () => new Map(initial?.items.map((line) => [String(line.itemId), Number(line.quantity)]) ?? []),
    [initial],
  );

  // Jumlah yang diminta outlet per barang, tetap terlihat walau jumlah kirim diubah.
  const requested = useMemo(
    () => new Map(request?.items.map((line) => [String(line.itemId), Number(line.quantity)]) ?? []),
    [request],
  );

  // Stok Pusat yang bisa dikirim untuk satu barang.
  function availableOf(itemId: string) {
    const item = itemById.get(itemId);
    return item ? Number(item.centralStock) + (previousQuantity.get(itemId) ?? 0) : null;
  }

  // Barang kiriman lama yang tidak ada lagi di daftar (dihapus saat mengubah).
  const removed =
    initial?.items.filter((line) => !items.some((row) => row.itemId === String(line.itemId))) ?? [];

  // Barang dari permintaan boleh diisi 0: barang itu tidak dikirim dan tidak ikut disimpan.
  function isSkipped(row: ItemRow) {
    if (initial || !request || !requested.has(row.itemId)) return false;
    const quantity = resolveQuantityEntry(row.quantity);
    return quantity.kind === "ready" && quantity.value === 0;
  }

  const focusAfterRender = useFocusAfterRender();

  // Setelah baris dihapus, fokus pindah ke baris penggantinya (atau baris sebelumnya).
  function removeRow(index: number) {
    const neighbor = items[index + 1] ?? items[index - 1];
    if (neighbor) focusAfterRender(fieldId.item(neighbor.key), "shipment-add-item");
    setItems((current) => current.filter((_, other) => other !== index));
  }

  function addRow() {
    const row = newRow();
    focusAfterRender(fieldId.item(row.key));
    setItems((current) => [...current, row]);
  }

  function updateRow(key: string, patch: Partial<ItemRow>) {
    setItems((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  // Barang yang tidak terdaftar di outlet baru dikeluarkan dari daftar (beserta jumlahnya), dan
  // disebut namanya supaya tidak hilang diam-diam.
  function changeDestination(value: string) {
    const outletName = options.outlets.find((outlet) => String(outlet.id) === value)?.name;
    const dropped = items.filter(
      (row) => row.itemId && !itemById.get(row.itemId)?.warehouseIds.includes(Number(value)),
    );
    setToWarehouseId(value);
    if (dropped.length === 0) return;
    const kept = items.filter((row) => !dropped.includes(row));
    setItems(kept.length > 0 ? kept : [newRow()]);
    toast(
      `${dropped.map((row) => itemById.get(row.itemId)?.name).join(", ")} tidak terdaftar di ${outletName}, dikeluarkan dari daftar.`,
    );
  }

  // Semua galat dikumpulkan sekaligus, urut sesuai letak kolomnya di halaman.
  function check(): Problem[] {
    const problems: Problem[] = [];
    if (date > today)
      problems.push({ id: "shipment-date", message: "Tanggal tidak boleh lebih dari hari ini." });
    if (!toWarehouseId)
      problems.push({ id: "shipment-destination", message: "Pilih outlet tujuan." });
    if (!carrierName.trim())
      problems.push({ id: "shipment-carrier", message: "Isi nama pengantar." });
    const used = new Set<string>();
    for (const row of items) {
      if (!row.itemId) {
        // Selama outlet belum dipilih, kolom barang masih terkunci: cukup galat di kolom outlet.
        if (toWarehouseId) problems.push({ id: fieldId.item(row.key), message: "Pilih barang." });
        continue;
      }
      if (used.has(row.itemId))
        problems.push({
          id: fieldId.item(row.key),
          message: "Barang ini sudah ada di baris lain.",
        });
      used.add(row.itemId);
      const quantity = resolveQuantityEntry(row.quantity);
      const available = availableOf(row.itemId);
      if (quantity.kind === "invalid")
        problems.push({ id: fieldId.quantity(row.key), message: quantity.message });
      else if (isSkipped(row)) continue;
      else if (quantity.kind !== "ready" || quantity.value <= 0)
        problems.push({
          id: fieldId.quantity(row.key),
          message:
            !initial && request && requested.has(row.itemId)
              ? "Isi jumlah kirim, atau 0 bila tidak dikirim."
              : initial
                ? "Isi jumlah lebih dari 0, atau hapus barisnya."
                : "Isi jumlah lebih dari 0.",
        });
      else if (available !== null && quantity.value > available)
        problems.push({
          id: fieldId.quantity(row.key),
          message: available <= 0 ? "Stok Pusat habis." : "Melebihi stok Pusat.",
          live: true,
        });
    }
    // Semua barang permintaan diisi 0: tidak ada yang dikirim.
    if (items.length > 0 && items.every(isSkipped))
      problems.push({
        id: fieldId.quantity(items[0].key),
        message: "Kirim paling sedikit satu barang, atau tolak permintaannya.",
      });
    return problems;
  }

  const problems = attempted ? check() : check().filter((problem) => problem.live);
  const errorOf = (id: string) => problems.find((problem) => problem.id === id)?.message;

  // Membawa ke kolom salah pertama.
  function focusProblem(problem: Problem | undefined) {
    if (!problem) return;
    const element = document.getElementById(problem.id);
    element?.scrollIntoView({ block: "center" });
    element?.focus({ preventScroll: true });
  }

  function handleSave() {
    setAttempted(true);
    const found = check();
    if (found.length > 0) focusProblem(found[0]);
    else setConfirming(true);
  }

  function submit() {
    const form = new FormData();
    if (initial) form.set("shipmentId", String(initial.id));
    // Saat mengubah, permintaannya sudah disetujui; requestId hanya untuk menyetujui yang baru.
    if (request && !initial) form.set("requestId", String(request.id));
    form.set("date", date);
    form.set("toWarehouseId", toWarehouseId);
    form.set("note", note);
    form.set("carrierName", carrierName);
    for (const row of items.filter((row) => !isSkipped(row))) {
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
        <div className="grid grid-cols-4 gap-fib-2">
          <Field label="Tanggal kirim" htmlFor="shipment-date">
            <Input
              id="shipment-date"
              type="date"
              value={date}
              max={today}
              onChange={(event) => setDate(event.target.value)}
              className="h-11"
              {...invalidProps(errorOf("shipment-date"), "shipment-date")}
            />
            <FieldError id="shipment-date" message={errorOf("shipment-date")} />
          </Field>
          <Field label="Outlet tujuan" htmlFor="shipment-destination">
            <Select
              id="shipment-destination"
              value={toWarehouseId}
              disabled={request !== null}
              {...invalidProps(errorOf("shipment-destination"), "shipment-destination")}
              onChange={(event) => changeDestination(event.target.value)}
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
            <FieldError id="shipment-destination" message={errorOf("shipment-destination")} />
          </Field>
          {/* Tertulis di surat jalan; bila barang yang diterima kurang, jelas siapa yang membawanya. */}
          <Field label="Pengantar" htmlFor="shipment-carrier">
            <Input
              id="shipment-carrier"
              value={carrierName}
              onChange={(event) => setCarrierName(event.target.value)}
              autoComplete="off"
              maxLength={80}
              className="h-11"
              {...invalidProps(errorOf("shipment-carrier"), "shipment-carrier")}
            />
            <FieldError id="shipment-carrier" message={errorOf("shipment-carrier")} />
          </Field>
          <Field label="Catatan" htmlFor="shipment-note">
            <Input
              id="shipment-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              autoComplete="off"
              className="h-11"
            />
          </Field>
        </div>
        {request ? (
          <p className="text-sm text-muted-foreground">
            Permintaan {request.number} dari {request.outlet}
            {request.note ? ` · catatan: ${request.note}` : ""}
          </p>
        ) : null}
      </SectionCard>

      <SectionCard title="Barang dari Pusat">
        <div
          className="grid grid-cols-[minmax(0,1.6fr)_10rem_14rem_auto] gap-fib-2 text-sm font-medium"
          aria-hidden
        >
          <span>Barang</span>
          <span>Tersedia di Pusat</span>
          <span>Jumlah kirim</span>
          <span className="w-11" />
        </div>
        <ul className="flex flex-col gap-fib-1">
          {items.map((row, index) => {
            const item = itemById.get(row.itemId);
            const available = availableOf(row.itemId);
            return (
              <li
                key={row.key}
                className="grid grid-cols-[minmax(0,1.6fr)_10rem_14rem_auto] items-start gap-fib-2"
              >
                <div className="flex flex-col gap-1">
                  <ItemCombobox
                    id={fieldId.item(row.key)}
                    invalid={Boolean(errorOf(fieldId.item(row.key)))}
                    aria-describedby={
                      errorOf(fieldId.item(row.key)) ? `${fieldId.item(row.key)}-error` : undefined
                    }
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
                  <FieldError id={fieldId.item(row.key)} message={errorOf(fieldId.item(row.key))} />
                </div>
                <div className="flex min-h-11 flex-col justify-center text-sm">
                  <span>
                    {available === null ? "–" : formatQuantity(available, formatUnit(item!.unit))}
                  </span>
                  {/* Jumlah yang diminta adalah acuan utama saat menyetujui, jadi tidak disamarkan. */}
                  {item && requested.has(row.itemId) ? (
                    <span className="text-xs">
                      Diminta {formatQuantity(requested.get(row.itemId)!, formatUnit(item.unit))}
                    </span>
                  ) : null}
                  {/* Stok dan target outlet tujuan, sebagai panduan jumlah kirim. */}
                  {item && destination && item.outlets[destination.id] ? (
                    <span className="text-xs text-muted-foreground">
                      Stok {destination.name}{" "}
                      {formatQuantity(
                        Number(item.outlets[destination.id].stock),
                        formatUnit(item.unit),
                      )}
                      {item.outlets[destination.id].target
                        ? ` · target ${formatQuantity(
                            Number(item.outlets[destination.id].target),
                            formatUnit(item.unit),
                          )}`
                        : ""}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1">
                  <QuantityField
                    id={fieldId.quantity(row.key)}
                    error={errorOf(fieldId.quantity(row.key))}
                    label={`Jumlah baris ${index + 1}`}
                    entry={row.quantity}
                    unit={item?.unit ?? ""}
                    disabled={!item}
                    onChange={(entry) => updateRow(row.key, { quantity: entry })}
                  />
                  {isSkipped(row) && !errorOf(fieldId.quantity(row.key)) ? (
                    <p className="text-xs text-warning">Tidak dikirim</p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="size-11"
                  aria-label={`Hapus barang baris ${index + 1}`}
                  disabled={items.length === 1}
                  onClick={() => removeRow(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
        <Button
          id="shipment-add-item"
          type="button"
          variant="outline"
          className="h-11 self-start px-fib-2"
          disabled={!toWarehouseId}
          onClick={addRow}
        >
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </SectionCard>

      <div className={cn(actionBarClass, "flex flex-col gap-fib-2")}>
        <FormError message={state && !state.ok ? state.message : null} />
        <div className="flex items-center justify-between gap-fib-1">
          <p className="flex items-center gap-1.5 text-sm">
            Pusat <ArrowRight className="size-4 text-muted-foreground" aria-hidden />{" "}
            {destination?.name ?? <span className="text-muted-foreground">Pilih outlet</span>}
            <span className="text-muted-foreground">
              · {items.filter((row) => row.itemId && !isSkipped(row)).length} barang
            </span>
          </p>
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
            {/* Mengubah tanpa perubahan apa pun tidak perlu disimpan (dan tidak perlu dicatat). */}
            <Button
              className="h-11 px-fib-3"
              disabled={pending || (initial !== null && !dirty)}
              onClick={handleSave}
            >
              <ButtonStatus pending={pending}>
                {initial ? "Simpan perubahan" : request ? "Setujui dan siapkan" : "Siapkan kiriman"}
              </ButtonStatus>
            </Button>
          </div>
        </div>
      </div>

      <LeaveGuard
        when={dirty && !pending}
        title={initial ? "Perubahan kiriman belum disimpan" : "Kiriman belum disimpan"}
      />

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {initial
                ? `Simpan perubahan kiriman ke ${destination?.name}?`
                : request
                  ? `Setujui permintaan ${request.number} dan siapkan kiriman ke ${destination?.name}?`
                  : `Siapkan kiriman ke ${destination?.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {initial
                ? "Stok Gudang Pusat disesuaikan dengan jumlah baru."
                : "Stok Gudang Pusat langsung berkurang. Barang berangkat setelah Anda menekan Kirim di rincian kiriman."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm">
            Pengantar <span className="font-medium">{formatPersonName(carrierName)}</span>
            {initial?.carrierName &&
            formatPersonName(initial.carrierName) !== formatPersonName(carrierName) ? (
              <span className="text-warning">
                {" "}
                · semula {formatPersonName(initial.carrierName)}
              </span>
            ) : null}
          </p>
          {/* Saat mengubah, yang berubah ditulis "lama → baru" supaya tidak perlu diingat sendiri. */}
          <ul className="list-disc pl-fib-3 text-sm">
            {items
              .filter((row) => !isSkipped(row))
              .map((row) => {
                const item = itemById.get(row.itemId);
                const unit = formatUnit(item?.unit ?? "");
                const quantity = resolveQuantityEntry(row.quantity);
                const value = quantity.kind === "ready" ? quantity.value : null;
                const before = initial ? previousQuantity.get(row.itemId) : undefined;
                return (
                  <li key={row.key}>
                    {item?.name} ·{" "}
                    {initial && before === undefined ? (
                      <span className="text-warning">
                        {value === null ? "" : formatQuantity(value, unit)} · baru
                      </span>
                    ) : before !== undefined && value !== null && before !== value ? (
                      <span className="text-warning">
                        {formatQuantity(before, unit)} → {formatQuantity(value, unit)} · diubah
                      </span>
                    ) : value === null ? (
                      ""
                    ) : (
                      formatQuantity(value, unit)
                    )}
                  </li>
                );
              })}
          </ul>
          {removed.length > 0 ? (
            <p className="text-sm text-warning">
              Dihapus:{" "}
              {removed
                .map((line) => {
                  const item = itemById.get(String(line.itemId));
                  return `${item?.name} (${formatQuantity(Number(line.quantity), formatUnit(item?.unit ?? ""))})`;
                })
                .join(", ")}
            </p>
          ) : null}
          {items.some(isSkipped) ? (
            <p className="text-sm text-warning">
              Tidak dikirim:{" "}
              {items
                .filter(isSkipped)
                .map((row) => itemById.get(row.itemId)?.name)
                .join(", ")}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button onClick={submit}>
              {initial ? "Ya, simpan" : request ? "Ya, setujui" : "Ya, siapkan"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
