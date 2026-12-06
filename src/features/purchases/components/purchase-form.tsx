"use client";

import { useActionState, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { Camera, FileText, Plus, Trash2, TrendingUp, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { actionBarClass } from "@/components/shared/action-bar";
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
import { formatPrice, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { compressReceipt } from "@/lib/image";
import { formatIncrease, priceIncrease } from "@/lib/price-alert";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import type { ActionResult } from "@/server/errors";
import type { PurchaseDetail, PurchaseFormOptions } from "@/server/services/purchase-queries";
import { ButtonStatus } from "@/components/shared/button-status";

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

// lineTotal: harga total baris sesuai nota (rupiah bulat). store: tempat beli, teks bebas.
type ItemRow = {
  key: string;
  itemId: string;
  warehouseId: string;
  quantity: QuantityEntry;
  lineTotal: number | null;
  store: string;
  // Tanggal kedaluwarsa opsional ("YYYY-MM-DD" atau kosong), untuk barang mudah basi.
  expiresOn: string;
};

type PurchaseFormProps = {
  options: PurchaseFormOptions;
  initial: PurchaseDetail | null;
  today: string;
};

// Kunci baris yang ditambahkan setelah halaman tampil. Baris awal memakai kunci tetap menurut
// urutannya, supaya hasil render server dan peramban sama (tanpa galat hydration).
let counter = 0;
const nextKey = () => `row-${++counter}`;

const STORE_OPTIONS_ID = "purchase-store-options";

// Baris baru menyalin tempat beli baris sebelumnya, karena biasanya beberapa barang dibeli di toko
// yang sama.
function newItemRow(store = ""): ItemRow {
  return {
    key: nextKey(),
    itemId: "",
    warehouseId: "",
    quantity: emptyQuantityEntry,
    lineTotal: null,
    store,
    expiresOn: "",
  };
}

export function PurchaseForm({ options, initial, today }: PurchaseFormProps) {
  const [date, setDate] = useState(initial?.date ?? today);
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
      lineTotal: line.lineTotal === null ? null : Number(line.lineTotal),
      store: line.store ?? "",
      expiresOn: line.expiresOn ?? "",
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
  // Jumlah harga semua baris, dibandingkan dengan total nota. Selisih tidak menghalangi simpan
  // (nota bisa memuat ongkos parkir, kantong plastik, atau potongan), tetapi diperlihatkan.
  const linesTotal = items.reduce((sum, row) => sum + (row.lineTotal ?? 0), 0);
  const noteDifference = totalAmount - linesTotal;
  // Barang yang harganya naik melewati ambang dibanding rata-rata 90 hari (Tahap 2 #8).
  const increases = items.flatMap((row) => {
    const item = itemById.get(row.itemId);
    const quantity = resolveQuantityEntry(row.quantity);
    if (!item?.averagePrice || !row.lineTotal || quantity.kind !== "ready" || quantity.value <= 0)
      return [];
    const unitPrice = row.lineTotal / quantity.value;
    const increase = priceIncrease(unitPrice, Number(item.averagePrice));
    return increase === null
      ? []
      : [
          {
            key: row.key,
            text: `${item.name} ${formatPrice(Math.round(unitPrice * 100) / 100)} / ${formatUnit(item.unit)}, naik ${formatIncrease(increase)} dari rata-rata ${formatRupiah(Math.round(Number(item.averagePrice)))}`,
          },
        ];
  });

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
      if (!row.lineTotal) return `Isi harga barang baris ${index + 1} sesuai nota.`;
      const picked = itemById.get(row.itemId);
      if (picked?.requiresExpiry && !row.expiresOn)
        return `Isi tanggal kedaluwarsa ${picked.name} (baris ${index + 1}).`;
      if (row.expiresOn && row.expiresOn < date)
        return `Tanggal kedaluwarsa baris ${index + 1} tidak boleh sebelum tanggal belanja.`;
    }
    if (date > today) return "Tanggal tidak boleh lebih dari hari ini.";
    return null;
  }

  function submit() {
    const form = new FormData();
    if (initial) form.set("purchaseId", String(initial.id));
    form.set("date", date);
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
      form.append("lineTotal", String(row.lineTotal ?? ""));
      form.append("store", row.store);
      form.append("expiresOn", row.expiresOn);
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
          const amount =
            quantity.kind === "ready"
              ? formatQuantity(quantity.value, formatUnit(item?.unit ?? ""))
              : "";
          const price = row.lineTotal ? ` · ${formatRupiah(row.lineTotal)}` : "";
          const store = row.store.trim() ? ` · ${row.store.trim()}` : "";
          return `${item?.name ?? ""} ${amount}${price}${store}`;
        }),
    }),
  );

  return (
    <>
      <SectionCard title="Data pembelian">
        <div className="grid gap-fib-2 md:grid-cols-2">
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
          <Field label="Catatan (opsional)" htmlFor="purchase-note">
            <Input
              id="purchase-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Misalnya belanja mingguan"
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
            className="inline-flex h-11 cursor-pointer items-center gap-fib-1 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors hover:bg-surface"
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
        <ul className="flex flex-col gap-fib-2">
          {items.map((row, index) => {
            const item = itemById.get(row.itemId);
            const quantity = resolveQuantityEntry(row.quantity);
            const unitLabel = formatUnit(item?.unit ?? "");
            const unitPrice =
              row.lineTotal && quantity.kind === "ready" && quantity.value > 0
                ? row.lineTotal / quantity.value
                : null;
            const increase =
              unitPrice !== null ? priceIncrease(unitPrice, Number(item?.averagePrice ?? 0)) : null;
            return (
              <li
                key={row.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-fib-1 border-b pb-fib-2 last:border-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_14rem_auto] md:gap-x-fib-2"
              >
                <div className="md:col-start-1 md:row-start-1">
                  <ItemCombobox
                    aria-label={`Barang baris ${index + 1}`}
                    value={row.itemId}
                    placeholder="Cari nama atau kode barang"
                    options={itemOptions}
                    onChange={(itemId) => {
                      const nextItem = itemById.get(itemId);
                      // Gudang tujuan disetel ulang bila barang baru tidak terdaftar di gudang yang dipilih.
                      const keepWarehouse = nextItem?.warehouseIds.includes(
                        Number(row.warehouseId),
                      );
                      updateItem(row.key, {
                        itemId,
                        warehouseId: keepWarehouse ? row.warehouseId : "",
                      });
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="size-11 md:col-start-4 md:row-start-1"
                  aria-label={`Hapus barang baris ${index + 1}`}
                  disabled={items.length === 1}
                  onClick={() =>
                    setItems((current) => current.filter((other) => other.key !== row.key))
                  }
                >
                  <Trash2 aria-hidden />
                </Button>
                <div className="col-span-2 md:col-span-1 md:col-start-2 md:row-start-1">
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
                <div className="col-span-2 md:col-span-1 md:col-start-3 md:row-start-1">
                  <QuantityField
                    id={`quantity-${row.key}`}
                    label={`Jumlah baris ${index + 1}`}
                    entry={row.quantity}
                    unit={item?.unit ?? ""}
                    disabled={!item}
                    onChange={(quantity) => updateItem(row.key, { quantity })}
                  />
                </div>
                {/* Tempat beli: teks bebas karena pemasok tidak tetap. Nama yang pernah dipakai
                    muncul sebagai saran, tetapi nama baru tetap boleh diketik. */}
                <div className="col-span-2 md:col-span-1 md:col-start-1 md:row-start-2">
                  <Input
                    aria-label={`Tempat beli baris ${index + 1}`}
                    list={STORE_OPTIONS_ID}
                    value={row.store}
                    maxLength={80}
                    autoComplete="off"
                    placeholder="Tempat beli, misalnya Eceran"
                    onChange={(event) => updateItem(row.key, { store: event.target.value })}
                    className="h-11"
                  />
                </div>
                {/* Kedaluwarsa (Tahap 2 #10): wajib untuk barang mudah basi, opsional untuk yang lain. */}
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1 md:col-start-2 md:row-start-2">
                  <Input
                    type="date"
                    aria-label={`Kedaluwarsa baris ${index + 1}`}
                    value={row.expiresOn}
                    min={date}
                    required={item?.requiresExpiry}
                    onChange={(event) => updateItem(row.key, { expiresOn: event.target.value })}
                    className={cn("h-11", !row.expiresOn && "text-muted-foreground")}
                  />
                  <p
                    className={cn(
                      "text-xs",
                      item?.requiresExpiry && !row.expiresOn
                        ? "font-medium text-amber-800"
                        : "text-muted-foreground",
                    )}
                  >
                    {item?.requiresExpiry ? "Kedaluwarsa (wajib)" : "Kedaluwarsa (opsional)"}
                  </p>
                </div>
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1 md:col-start-3 md:row-start-2">
                  <MoneyInput
                    aria-label={`Harga total baris ${index + 1}`}
                    value={row.lineTotal}
                    disabled={!item}
                    onChange={(lineTotal) => updateItem(row.key, { lineTotal })}
                  />
                  <p className="text-xs text-muted-foreground">
                    {unitPrice !== null
                      ? `Harga total · ${formatPrice(Math.round(unitPrice * 100) / 100)} / ${unitLabel}`
                      : "Harga total sesuai nota"}
                  </p>
                  {increase !== null ? (
                    <p className="flex items-start gap-1 text-xs font-medium text-amber-700">
                      <TrendingUp className="mt-px size-3.5 shrink-0" aria-hidden />
                      Naik {formatIncrease(increase)} dari rata-rata 90 hari (
                      {formatRupiah(Math.round(Number(item?.averagePrice)))} / {unitLabel})
                    </p>
                  ) : null}
                  {item?.lastPrice ? (
                    <p className="text-xs text-muted-foreground">
                      Terakhir {formatPrice(Number(item.lastPrice.pricePerUnit))} / {unitLabel}
                      {item.lastPrice.store ? ` di ${item.lastPrice.store}` : ""}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <datalist id={STORE_OPTIONS_ID}>
          {options.stores.map((store) => (
            <option key={store} value={store} />
          ))}
        </datalist>
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start px-fib-2"
          onClick={() =>
            setItems((current) => [...current, newItemRow(current.at(-1)?.store ?? "")])
          }
        >
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </SectionCard>

      <div className={cn(actionBarClass, "flex flex-col gap-fib-2")}>
        <FormError message={localError ?? (state && !state.ok ? state.message : null)} />
        <div className="flex flex-col gap-fib-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="px-fib-1 text-sm">
            <p>
              Total nota <span className="font-semibold">{formatRupiah(totalAmount)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Jumlah harga barang {formatRupiah(linesTotal)}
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
            <ButtonStatus pending={pending}>
              {initial ? "Simpan perubahan" : "Simpan pembelian"}
            </ButtonStatus>
          </Button>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {initial ? "Simpan perubahan pembelian?" : "Simpan pembelian?"}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogDescription asChild>
            <div className="flex flex-col gap-fib-2 text-sm text-foreground">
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
                Total nota <span className="font-medium">{formatRupiah(totalAmount)}</span>
              </p>
              <p>
                Jumlah harga barang <span className="font-medium">{formatRupiah(linesTotal)}</span>
              </p>
              {increases.length > 0 ? (
                <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-fib-1 text-amber-800">
                  <TrendingUp className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <div>
                    <p className="font-medium">Harga naik lebih dari 20% dari rata-rata 90 hari</p>
                    <ul className="list-disc pl-fib-2">
                      {increases.map((entry) => (
                        <li key={entry.key}>{entry.text}</li>
                      ))}
                    </ul>
                    <p>Pastikan angkanya sesuai nota.</p>
                  </div>
                </div>
              ) : null}
              {noteDifference !== 0 ? (
                <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 p-fib-1 text-amber-800">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Total nota {noteDifference > 0 ? "lebih besar" : "lebih kecil"}{" "}
                  {formatRupiah(Math.abs(noteDifference))} dari jumlah harga barang. Periksa lagi
                  bila bukan karena ongkos atau potongan.
                </p>
              ) : null}
            </div>
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button onClick={submit}>Ya, simpan</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
