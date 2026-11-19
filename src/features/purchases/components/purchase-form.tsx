"use client";

import { useActionState, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { Camera, FileText, Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { MoneyInput } from "@/components/shared/money-input";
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
import { Label } from "@/components/ui/label";
import { savePurchaseAction } from "@/features/purchases/actions";
import { formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { compressReceipt } from "@/lib/image";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import type { ActionResult } from "@/server/errors";
import type { PurchaseDetail, PurchaseFormOptions } from "@/server/services/purchase-queries";

type ReceiptRow =
  | {
      key: string;
      kind: "existing";
      id: number;
      fileName: string;
      isPdf: boolean;
      amount: number | null;
    }
  | { key: string; kind: "new"; file: File; previewUrl: string | null; amount: number | null };

type ItemRow = { key: string; itemId: string; warehouseId: string; quantity: QuantityEntry };

type PurchaseFormProps = {
  options: PurchaseFormOptions;
  initial: PurchaseDetail | null;
  currentUserId: number;
  today: string;
};

// Kunci baris yang ditambahkan setelah halaman tampil. Baris awal memakai kunci tetap menurut
// urutannya, supaya hasil render server dan peramban sama (tanpa galat hydration).
let counter = 0;
const nextKey = () => `row-${++counter}`;

// Selisih nominal nota dan nilai harga master yang dianggap perlu diperiksa ulang.
const WARNING_RATIO = 0.2;

function newItemRow(): ItemRow {
  return { key: nextKey(), itemId: "", warehouseId: "", quantity: emptyQuantityEntry };
}

export function PurchaseForm({ options, initial, currentUserId, today }: PurchaseFormProps) {
  const [date, setDate] = useState(initial?.date ?? today);
  const [paidById, setPaidById] = useState(String(initial?.paidById ?? currentUserId));
  const [note, setNote] = useState(initial?.note ?? "");
  const [receipts, setReceipts] = useState<ReceiptRow[]>(
    initial?.receipts.map((receipt, index) => ({
      key: `receipt-${index}`,
      kind: "existing" as const,
      id: receipt.id,
      fileName: receipt.fileName,
      isPdf: receipt.isPdf,
      amount: Number(receipt.amount),
    })) ?? [],
  );
  const [items, setItems] = useState<ItemRow[]>(
    initial?.items.map((line, index) => ({
      key: `item-${index}`,
      itemId: String(line.itemId),
      warehouseId: String(line.warehouseId),
      quantity: { text: line.quantity.replace(".", ",") },
    })) ?? [{ ...newItemRow(), key: "item-0" }],
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(
    savePurchaseAction,
    null,
  );

  // Membersihkan pratinjau gambar dari memori saat halaman ditinggalkan.
  const previewUrls = useRef<string[]>([]);
  useEffect(() => () => previewUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const itemById = useMemo(
    () => new Map(options.items.map((item) => [String(item.id), item])),
    [options.items],
  );
  const itemOptions = useMemo(
    () =>
      options.items.map((item) => ({
        value: String(item.id),
        label: item.name,
        hint: `${item.code} · ${formatUnit(item.unit)}`,
        keywords: item.code,
      })),
    [options.items],
  );
  const warehouseName = useMemo(
    () => new Map(options.warehouses.map((warehouse) => [String(warehouse.id), warehouse.name])),
    [options.warehouses],
  );

  const totalAmount = receipts.reduce((sum, receipt) => sum + (receipt.amount ?? 0), 0);
  // Perkiraan nilai menurut harga master saat ini, hanya untuk pembanding dengan nominal nota.
  const masterValue = items.reduce((sum, row) => {
    const item = itemById.get(row.itemId);
    const quantity = resolveQuantityEntry(row.quantity);
    if (!item?.pricePerUnit || quantity.kind !== "ready") return sum;
    return sum + Number(item.pricePerUnit) * quantity.value;
  }, 0);
  const farFromMaster =
    masterValue > 0 &&
    totalAmount > 0 &&
    Math.abs(totalAmount - masterValue) / masterValue > WARNING_RATIO;

  async function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    setCompressing(true);
    const added: ReceiptRow[] = [];
    for (const original of Array.from(fileList)) {
      const file = await compressReceipt(original);
      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      if (previewUrl) previewUrls.current.push(previewUrl);
      added.push({ key: nextKey(), kind: "new", file, previewUrl, amount: null });
    }
    setReceipts((current) => [...current, ...added]);
    setCompressing(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  function updateItem(key: string, patch: Partial<ItemRow>) {
    setItems((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  // Pemeriksaan di browser sebelum ringkasan ditampilkan; server tetap memeriksa ulang semuanya.
  function check(): string | null {
    if (receipts.length === 0) return "Tambahkan minimal satu foto nota.";
    if (receipts.some((receipt) => receipt.amount === null)) return "Isi nominal setiap nota.";
    if (items.length === 0) return "Tambahkan minimal satu barang.";
    for (const [index, row] of items.entries()) {
      if (!row.itemId || !row.warehouseId)
        return `Lengkapi barang dan gudang di baris ${index + 1}.`;
      const quantity = resolveQuantityEntry(row.quantity);
      if (quantity.kind === "invalid") return `Baris ${index + 1}: ${quantity.message}`;
      if (quantity.kind !== "ready" || quantity.value <= 0)
        return `Jumlah di baris ${index + 1} harus lebih dari 0.`;
    }
    if (date > today) return "Tanggal tidak boleh lebih dari hari ini.";
    return null;
  }

  function submit() {
    const form = new FormData();
    if (initial) form.set("purchaseId", String(initial.id));
    form.set("date", date);
    form.set("paidById", paidById);
    form.set("note", note);
    for (const receipt of receipts) {
      if (receipt.kind === "existing") {
        form.append("keptReceiptId", String(receipt.id));
        form.append("keptReceiptAmount", String(receipt.amount));
      } else {
        form.append("receiptFile", receipt.file);
        form.append("receiptAmount", String(receipt.amount));
      }
    }
    for (const row of items) {
      const quantity = resolveQuantityEntry(row.quantity);
      form.append("itemId", row.itemId);
      form.append("warehouseId", row.warehouseId);
      form.append("quantity", quantity.kind === "ready" ? quantity.text : "");
    }
    setConfirming(false);
    startTransition(() => formAction(form));
  }

  // Ringkasan per gudang untuk jendela konfirmasi.
  const perWarehouse = [...new Set(items.map((row) => row.warehouseId).filter(Boolean))].map(
    (warehouseId) => ({
      name: warehouseName.get(warehouseId) ?? "",
      lines: items
        .filter((row) => row.warehouseId === warehouseId)
        .map((row) => {
          const item = itemById.get(row.itemId);
          const quantity = resolveQuantityEntry(row.quantity);
          return `${item?.name ?? ""} ${quantity.kind === "ready" ? formatQuantity(quantity.value, formatUnit(item?.unit ?? "")) : ""}`;
        }),
    }),
  );

  return (
    <>
      <SectionCard title="Data pembelian">
        <div className="grid gap-fib-2 md:grid-cols-3">
          <Field label="Tanggal belanja" htmlFor="purchase-date">
            <Input
              id="purchase-date"
              type="date"
              value={date}
              max={today}
              onChange={(event) => setDate(event.target.value)}
              className="h-11"
            />
          </Field>
          <Field label="Dibayar oleh" htmlFor="purchase-payer">
            <Select
              id="purchase-payer"
              value={paidById}
              onChange={(event) => setPaidById(event.target.value)}
            >
              {options.payers.map((payer) => (
                <option key={payer.id} value={payer.id}>
                  {payer.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Catatan (opsional)" htmlFor="purchase-note">
            <Input
              id="purchase-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Misalnya nama toko"
              autoComplete="off"
              className="h-11"
            />
          </Field>
        </div>
      </SectionCard>

      <SectionCard
        title="Nota"
        action={<p className="text-sm text-muted-foreground">Total {formatRupiah(totalAmount)}</p>}
      >
        {receipts.length > 0 ? (
          <ul className="flex flex-col gap-fib-1">
            {receipts.map((receipt, index) => (
              <li
                key={receipt.key}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-fib-2 rounded-lg border p-fib-1 sm:grid-cols-[3.5rem_minmax(0,1fr)_12rem_auto]"
              >
                <span className="flex size-14 items-center justify-center overflow-hidden rounded-md bg-surface text-muted-foreground">
                  {receipt.kind === "new" && receipt.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal dari file yang baru dipilih
                    <img src={receipt.previewUrl} alt="" className="size-full object-cover" />
                  ) : receipt.kind === "existing" && !receipt.isPdf ? (
                    // eslint-disable-next-line @next/next/no-img-element -- dialirkan lewat server khusus Super Admin
                    <img
                      src={`/api/receipts/${receipt.id}`}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <FileText className="size-6" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 truncate text-sm">
                  {receipt.kind === "new" ? receipt.file.name : receipt.fileName}
                  {receipt.kind === "new" ? (
                    <span className="block text-xs text-muted-foreground">Baru</span>
                  ) : null}
                </span>
                <div className="col-span-2 sm:col-span-1 sm:col-start-3">
                  <MoneyInput
                    aria-label={`Nominal nota ${index + 1}`}
                    value={receipt.amount}
                    onChange={(amount) =>
                      setReceipts((current) =>
                        current.map((row) => (row.key === receipt.key ? { ...row, amount } : row)),
                      )
                    }
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="col-start-3 row-start-1 size-11 sm:col-start-4"
                  aria-label={`Hapus nota ${index + 1}`}
                  onClick={() =>
                    setReceipts((current) => current.filter((row) => row.key !== receipt.key))
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada nota. Minimal satu foto nota.</p>
        )}
        <div>
          <input
            ref={fileInput}
            id="receipt-files"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(event) => addFiles(event.target.files)}
          />
          <Label
            htmlFor="receipt-files"
            className="inline-flex h-11 cursor-pointer items-center gap-fib-1 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
          >
            <Camera className="size-4" aria-hidden />
            {compressing ? "Menyiapkan foto..." : "Tambah foto nota"}
          </Label>
        </div>
      </SectionCard>

      <SectionCard title="Barang">
        <div
          className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_14rem_auto] gap-fib-2 text-sm font-medium md:grid"
          aria-hidden
        >
          <span>Barang</span>
          <span>Gudang tujuan</span>
          <span>Jumlah</span>
          <span className="w-11" />
        </div>
        <ul className="flex flex-col gap-fib-2 md:gap-fib-1">
          {items.map((row, index) => {
            const item = itemById.get(row.itemId);
            return (
              <li
                key={row.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-fib-1 max-md:border-b max-md:pb-fib-2 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_14rem_auto] md:gap-fib-2"
              >
                <ItemCombobox
                  aria-label={`Barang baris ${index + 1}`}
                  value={row.itemId}
                  placeholder="Cari nama atau kode barang"
                  options={itemOptions}
                  onChange={(itemId) => {
                    const nextItem = itemById.get(itemId);
                    // Gudang tujuan disetel ulang bila barang baru tidak terdaftar di gudang yang dipilih.
                    const keepWarehouse = nextItem?.warehouseIds.includes(Number(row.warehouseId));
                    updateItem(row.key, {
                      itemId,
                      warehouseId: keepWarehouse ? row.warehouseId : "",
                    });
                  }}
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
                <div className="col-span-2 md:col-span-1">
                  <Select
                    aria-label={`Gudang tujuan baris ${index + 1}`}
                    value={row.warehouseId}
                    disabled={!item}
                    onChange={(event) => updateItem(row.key, { warehouseId: event.target.value })}
                  >
                    <option value="" disabled>
                      Pilih gudang
                    </option>
                    {options.warehouses
                      .filter((warehouse) => item?.warehouseIds.includes(warehouse.id))
                      .map((warehouse) => (
                        <option key={warehouse.id} value={warehouse.id}>
                          {warehouse.name}
                        </option>
                      ))}
                  </Select>
                </div>
                <div className="col-span-2 md:col-span-1">
                  <QuantityField
                    id={`quantity-${row.key}`}
                    label={`Jumlah baris ${index + 1}`}
                    entry={row.quantity}
                    unit={item?.unit ?? ""}
                    disabled={!item}
                    onChange={(quantity) => updateItem(row.key, { quantity })}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start px-fib-2"
          onClick={() => setItems((current) => [...current, newItemRow()])}
        >
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </SectionCard>

      <div className="sticky bottom-[5.25rem] z-20 flex flex-col gap-fib-2 rounded-xl bg-card p-fib-2 shadow-lg ring-1 ring-black/10 lg:bottom-fib-2">
        <FormError message={localError ?? (state && !state.ok ? state.message : null)} />
        <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="px-fib-1 text-sm">
            <p>
              Total nota <span className="font-semibold">{formatRupiah(totalAmount)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Nilai menurut harga master {formatRupiah(Math.round(masterValue))}
            </p>
          </div>
          <Button
            className="h-11 px-fib-3"
            disabled={pending || compressing}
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
            {pending ? "Menyimpan..." : initial ? "Simpan perubahan" : "Simpan pembelian"}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {initial ? "Simpan perubahan pembelian?" : "Simpan pembelian?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Stok Gudang Pusat langsung bertambah setelah disimpan. Barang ke outlet dicatat
              sebagai kiriman dan baru menambah stok outlet setelah outlet menekan Diterima.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-fib-2 text-sm">
            {perWarehouse.map((group) => (
              <div key={group.name}>
                <p className="font-medium">Masuk ke {group.name}</p>
                <ul className="list-disc pl-fib-3 text-muted-foreground">
                  {group.lines.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              </div>
            ))}
            <p>
              Dibayar oleh{" "}
              <span className="font-medium">
                {options.payers.find((payer) => String(payer.id) === paidById)?.name}
              </span>
              , total nota <span className="font-medium">{formatRupiah(totalAmount)}</span>
            </p>
            {farFromMaster ? (
              <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-fib-1 text-amber-800">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                Total nota berbeda lebih dari 20% dari nilai harga master (
                {formatRupiah(Math.round(masterValue))}). Periksa nominal dan jumlahnya, atau
                perbarui harga master.
              </p>
            ) : null}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button onClick={submit}>Ya, simpan</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
