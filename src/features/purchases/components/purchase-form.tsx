"use client";

import { useActionState, useEffect, useMemo, useRef, useState, startTransition } from "react";
import { Camera, FileText, Plus, Trash2, TrendingUp, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";
import { actionBarClass } from "@/components/shared/action-bar";
import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import { LeaveGuard } from "@/components/shared/leave-guard";
import { MoneyInput } from "@/components/shared/money-input";
import { ItemCombobox } from "@/components/shared/item-combobox";
import { useFocusAfterRender } from "@/components/shared/use-focus-after-render";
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
import { formatDateKey, formatPrice, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { compressReceipt } from "@/lib/image";
import { formatIncrease, priceIncrease } from "@/lib/price-alert";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import type { ActionResult } from "@/server/errors";
import type { PurchaseDetail, PurchaseFormOptions } from "@/server/services/purchase-queries";
import { ButtonStatus } from "@/components/shared/button-status";
import { StatusBadge } from "@/components/shared/status-badge";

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
  // Barang ke outlet yang sudah menerimanya: barang, gudang, dan jumlah tidak bisa diubah lagi
  // (aturan yang sama diperiksa server); harga, tempat beli, dan kedaluwarsa tetap boleh.
  received: boolean;
};

// Satu galat isian: id kolom yang salah (untuk ditandai dan difokus) dan pesannya.
type Problem = { id: string; message: string };

// Id kolom per baris, dipakai untuk label, penanda galat, dan lompatan fokus.
const fieldId = {
  receiptAmount: (key: string) => `receipt-amount-${key}`,
  item: (key: string) => `item-${key}`,
  warehouse: (key: string) => `warehouse-${key}`,
  quantity: (key: string) => `quantity-${key}`,
  store: (key: string) => `store-${key}`,
  expires: (key: string) => `expires-${key}`,
  total: (key: string) => `total-${key}`,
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

// Label baris kedua tiap barang (Tempat beli, Kedaluwarsa, Harga total), seukuran kepala kolom
// baris pertama (Barang, Gudang tujuan, Jumlah) supaya satu barang memakai satu ukuran label.
const rowLabel = "text-sm font-medium";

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
    received: false,
  };
}

export function PurchaseForm({ options, initial, today }: PurchaseFormProps) {
  // Outlet yang sudah menerima barang pembelian ini. Baris baru tidak boleh menuju outlet ini,
  // karena barang ke outlet tersebut tidak bisa ditambah lagi.
  const receivedWarehouses = useMemo(
    () => new Set((initial?.receivedWarehouseIds ?? []).map(String)),
    [initial],
  );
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
      received: receivedWarehouses.has(String(line.warehouseId)),
    })) ?? [{ ...newItemRow(), key: "item-0" }],
  );
  // Isian dibandingkan dengan keadaan saat halaman dibuka: bila berbeda, meninggalkan halaman
  // meminta konfirmasi supaya isian tidak hilang tanpa sengaja.
  const snapshot = JSON.stringify({
    date,
    note,
    receipts: receipts.map((receipt) =>
      receipt.kind === "existing" ? [receipt.id, receipt.amount] : [receipt.key, receipt.amount],
    ),
    items: items.map((row) => [
      row.itemId,
      row.warehouseId,
      row.quantity.text,
      row.lineTotal,
      row.store,
      row.expiresOn,
    ]),
  });
  const [initialSnapshot] = useState(snapshot);
  const dirty = snapshot !== initialSnapshot;
  // Setelah tombol simpan ditekan sekali, galat ditampilkan dan ikut hilang saat isiannya dibetulkan.
  const [attempted, setAttempted] = useState(false);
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
  // Barang nonaktif hanya muncul di baris yang sudah memakainya (pembelian lama yang diubah); baris
  // lain hanya bisa memilih barang aktif.
  const allItemOptions = useMemo(
    () =>
      options.items.map((item) => ({
        value: String(item.id),
        label: item.name,
        hint: `${item.code} · ${formatUnit(item.unit)}${item.active ? "" : " · nonaktif"}`,
        keywords: item.code,
        active: item.active,
      })),
    [options.items],
  );
  const activeItemOptions = useMemo(
    () => allItemOptions.filter((option) => option.active),
    [allItemOptions],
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

  const focusAfterRender = useFocusAfterRender();

  // Setelah nota atau baris dihapus, fokus pindah ke penggantinya (atau yang sebelumnya). Baris
  // yang sudah diterima outlet hanya bisa diubah harganya, jadi kolom harga menjadi cadangan.
  function removeReceipt(index: number) {
    const neighbor = receipts[index + 1] ?? receipts[index - 1];
    focusAfterRender(...(neighbor ? [fieldId.receiptAmount(neighbor.key)] : []), "receipt-files");
    setReceipts((current) => current.filter((_, other) => other !== index));
  }

  function removeItem(index: number) {
    const neighbor = items[index + 1] ?? items[index - 1];
    if (neighbor)
      focusAfterRender(
        fieldId.item(neighbor.key),
        fieldId.total(neighbor.key),
        "purchase-add-item",
      );
    setItems((current) => current.filter((_, other) => other !== index));
  }

  function addItem() {
    const row = newItemRow(items.at(-1)?.store ?? "");
    focusAfterRender(fieldId.item(row.key));
    setItems((current) => [...current, row]);
  }

  function updateItem(key: string, patch: Partial<ItemRow>) {
    setItems((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  // Pemeriksaan di browser sebelum ringkasan ditampilkan; server tetap memeriksa ulang semuanya.
  // Semua galat dikumpulkan sekaligus, urut sesuai letak kolomnya di halaman.
  function check(): Problem[] {
    const problems: Problem[] = [];
    if (date > today)
      problems.push({ id: "purchase-date", message: "Tanggal tidak boleh lebih dari hari ini." });
    if (receipts.length === 0)
      problems.push({ id: "receipt-files", message: "Tambahkan minimal satu foto nota." });
    for (const receipt of receipts) {
      if (receipt.amount === null)
        problems.push({ id: fieldId.receiptAmount(receipt.key), message: "Isi nominal nota." });
    }
    for (const row of items) {
      const picked = itemById.get(row.itemId);
      if (!picked) {
        problems.push({ id: fieldId.item(row.key), message: "Pilih barang." });
        continue;
      }
      if (!row.warehouseId)
        problems.push({ id: fieldId.warehouse(row.key), message: "Pilih gudang tujuan." });
      const quantity = resolveQuantityEntry(row.quantity);
      if (quantity.kind === "invalid")
        problems.push({ id: fieldId.quantity(row.key), message: quantity.message });
      else if (quantity.kind !== "ready" || quantity.value <= 0)
        problems.push({ id: fieldId.quantity(row.key), message: "Isi jumlah lebih dari 0." });
      if (picked.requiresExpiry && !row.expiresOn)
        problems.push({ id: fieldId.expires(row.key), message: "Isi tanggal kedaluwarsa." });
      else if (row.expiresOn && row.expiresOn < date)
        problems.push({
          id: fieldId.expires(row.key),
          message: "Tidak boleh sebelum tanggal belanja.",
        });
      if (!row.lineTotal)
        problems.push({ id: fieldId.total(row.key), message: "Isi harga total sesuai nota." });
    }
    return problems;
  }

  const problems = attempted ? check() : [];
  const errorOf = (id: string) => problems.find((problem) => problem.id === id)?.message;

  // Membawa ke kolom salah pertama. Foto nota memakai kolom file tersembunyi, jadi tombolnya
  // yang digulir ke tengah layar.
  function focusProblem(problem: Problem | undefined) {
    if (!problem) return;
    const element = document.getElementById(problem.id);
    const target =
      problem.id === "receipt-files"
        ? document.querySelector('label[for="receipt-files"]')
        : element;
    target?.scrollIntoView({ block: "center" });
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
  // Saat mengubah, tiap baris dibandingkan dengan baris aslinya (kunci baris tidak berubah):
  // yang berubah ditulis "lama → baru" dan diberi label, supaya tidak perlu diingat sendiri.
  const originalByKey = new Map(initial?.items.map((line, index) => [`item-${index}`, line]) ?? []);
  const nameOf = (itemId: string) => itemById.get(itemId)?.name ?? "";
  const amountOf = (itemId: string, value: number) =>
    formatQuantity(value, formatUnit(itemById.get(itemId)?.unit ?? ""));
  const changed = (before: string, after: string) =>
    before === after ? after : `${before} → ${after}`;
  const perWarehouse = [...new Set(items.map((row) => row.warehouseId).filter(Boolean))].map(
    (warehouseId) => ({
      id: warehouseId,
      name: warehouseName.get(warehouseId) ?? "",
      lines: items
        .filter((row) => row.warehouseId === warehouseId)
        .map((row) => {
          const quantity = resolveQuantityEntry(row.quantity);
          const amount = quantity.kind === "ready" ? amountOf(row.itemId, quantity.value) : "";
          const price = row.lineTotal ? formatRupiah(row.lineTotal) : "";
          const store = row.store.trim();
          const original = originalByKey.get(row.key);
          if (!initial || !original) {
            const text = [`${nameOf(row.itemId)} ${amount}`, price, store]
              .filter(Boolean)
              .join(" · ");
            return { key: row.key, text, mark: initial ? "baru" : null };
          }
          const before = {
            name: nameOf(String(original.itemId)),
            amount: amountOf(String(original.itemId), Number(original.quantity)),
            price: original.lineTotal ? formatRupiah(Number(original.lineTotal)) : "",
            store: original.store ?? "",
            expires: original.expiresOn ?? "",
          };
          const parts = [
            `${changed(before.name, nameOf(row.itemId))} ${changed(before.amount, amount)}`,
            changed(before.price || "–", price || "–"),
            store || before.store ? changed(before.store || "–", store || "–") : "",
            row.expiresOn !== before.expires
              ? `kedaluwarsa ${changed(
                  before.expires ? formatDateKey(before.expires) : "–",
                  row.expiresOn ? formatDateKey(row.expiresOn) : "–",
                )}`
              : "",
            String(original.warehouseId) !== row.warehouseId
              ? `semula ke ${warehouseName.get(String(original.warehouseId)) ?? ""}`
              : "",
          ];
          const text = parts.filter((part) => part && part !== "–").join(" · ");
          return { key: row.key, text, mark: text.includes("→") || parts[4] ? "diubah" : null };
        }),
    }),
  );
  const removedLines =
    initial?.items.flatMap((line, index) =>
      items.some((row) => row.key === `item-${index}`)
        ? []
        : [
            `${nameOf(String(line.itemId))} ${amountOf(String(line.itemId), Number(line.quantity))}`,
          ],
    ) ?? [];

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
              {...invalidProps(errorOf("purchase-date"), "purchase-date")}
            />
            <FieldError id="purchase-date" message={errorOf("purchase-date")} />
          </Field>
          <Field label="Catatan" htmlFor="purchase-note">
            <Input
              id="purchase-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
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
                    id={fieldId.receiptAmount(receipt.key)}
                    aria-label={`Nominal nota ${index + 1}`}
                    {...invalidProps(
                      errorOf(fieldId.receiptAmount(receipt.key)),
                      fieldId.receiptAmount(receipt.key),
                    )}
                    value={receipt.amount}
                    onChange={(amount) =>
                      setReceipts((current) =>
                        current.map((row) => (row.key === receipt.key ? { ...row, amount } : row)),
                      )
                    }
                  />
                  <FieldError
                    id={fieldId.receiptAmount(receipt.key)}
                    message={errorOf(fieldId.receiptAmount(receipt.key))}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="col-start-3 row-start-1 size-11 sm:col-start-4"
                  aria-label={`Hapus nota ${index + 1}`}
                  onClick={() => removeReceipt(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada nota. Minimal satu foto nota.</p>
        )}
        <div className="flex flex-col gap-1">
          <input
            ref={fileInput}
            id="receipt-files"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="peer sr-only"
            onChange={(event) => addFiles(event.target.files)}
            {...invalidProps(errorOf("receipt-files"), "receipt-files")}
          />
          <Label
            htmlFor="receipt-files"
            className={cn(
              "inline-flex h-11 w-fit cursor-pointer items-center gap-fib-1 rounded-lg border bg-card px-fib-2 text-sm font-medium transition-colors peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-surface",
              errorOf("receipt-files") && "border-destructive",
            )}
          >
            <Camera className="size-4" aria-hidden />
            {compressing ? "Menyiapkan foto..." : "Tambah foto nota"}
          </Label>
          <FieldError id="receipt-files" message={errorOf("receipt-files")} />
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
            const ids = {
              item: fieldId.item(row.key),
              warehouse: fieldId.warehouse(row.key),
              quantity: fieldId.quantity(row.key),
              store: fieldId.store(row.key),
              expires: fieldId.expires(row.key),
              total: fieldId.total(row.key),
            };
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
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-fib-1 gap-y-fib-2 border-b pb-fib-3 last:border-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_14rem_auto] md:gap-x-fib-2"
              >
                <div className="flex flex-col gap-1 md:col-start-1 md:row-start-1">
                  <ItemCombobox
                    id={ids.item}
                    aria-label={`Barang baris ${index + 1}`}
                    invalid={Boolean(errorOf(ids.item))}
                    aria-describedby={errorOf(ids.item) ? `${ids.item}-error` : undefined}
                    value={row.itemId}
                    disabled={row.received}
                    placeholder="Cari nama atau kode barang"
                    options={item?.active === false ? allItemOptions : activeItemOptions}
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
                  <FieldError id={ids.item} message={errorOf(ids.item)} />
                  {row.received ? <StatusBadge tone="done" label="Diterima" /> : null}
                </div>
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1 md:col-start-2 md:row-start-1">
                  <Select
                    id={ids.warehouse}
                    aria-label={`Gudang tujuan baris ${index + 1}`}
                    {...invalidProps(errorOf(ids.warehouse), ids.warehouse)}
                    value={row.warehouseId}
                    disabled={!item || row.received}
                    onChange={(event) => updateItem(row.key, { warehouseId: event.target.value })}
                  >
                    <option value="" disabled>
                      Pilih gudang
                    </option>
                    {/* Outlet yang sudah menerima barang pembelian ini tetap tampil, tetapi tidak
                        bisa dipilih untuk baris baru, supaya tidak hilang tanpa alasan. */}
                    {options.warehouses
                      .filter((warehouse) => item?.warehouseIds.includes(warehouse.id))
                      .map((warehouse) => {
                        const locked =
                          !row.received && receivedWarehouses.has(String(warehouse.id));
                        return (
                          <option key={warehouse.id} value={warehouse.id} disabled={locked}>
                            {locked ? `${warehouse.name} · sudah diterima` : warehouse.name}
                          </option>
                        );
                      })}
                  </Select>
                  <FieldError id={ids.warehouse} message={errorOf(ids.warehouse)} />
                </div>
                <div className="col-span-2 md:col-span-1 md:col-start-3 md:row-start-1">
                  <QuantityField
                    id={ids.quantity}
                    label={`Jumlah baris ${index + 1}`}
                    entry={row.quantity}
                    unit={item?.unit ?? ""}
                    disabled={!item || row.received}
                    error={errorOf(ids.quantity)}
                    onChange={(quantity) => updateItem(row.key, { quantity })}
                  />
                </div>
                {/* Tempat beli: teks bebas karena pemasok tidak tetap. Nama yang pernah dipakai
                    muncul sebagai saran, tetapi nama baru tetap boleh diketik. */}
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1 md:col-start-1 md:row-start-2">
                  <Label htmlFor={ids.store} className={rowLabel}>
                    Tempat beli
                  </Label>
                  <Input
                    id={ids.store}
                    aria-label={`Tempat beli baris ${index + 1}`}
                    list={STORE_OPTIONS_ID}
                    value={row.store}
                    maxLength={80}
                    autoComplete="off"
                    onChange={(event) => updateItem(row.key, { store: event.target.value })}
                    className="h-11"
                  />
                </div>
                {/* Kedaluwarsa (Tahap 2 #10): wajib untuk barang mudah basi, opsional untuk yang lain. */}
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1 md:col-start-2 md:row-start-2">
                  <Label htmlFor={ids.expires} className={rowLabel}>
                    {item?.requiresExpiry ? "Kedaluwarsa (wajib)" : "Kedaluwarsa (opsional)"}
                  </Label>
                  <Input
                    id={ids.expires}
                    type="date"
                    aria-label={`Kedaluwarsa baris ${index + 1}`}
                    {...invalidProps(errorOf(ids.expires), ids.expires)}
                    value={row.expiresOn}
                    min={date}
                    required={item?.requiresExpiry}
                    onChange={(event) => updateItem(row.key, { expiresOn: event.target.value })}
                    className={cn("h-11", !row.expiresOn && "text-muted-foreground")}
                  />
                  <FieldError id={ids.expires} message={errorOf(ids.expires)} />
                </div>
                <div className="col-span-2 flex flex-col gap-1 md:col-span-1 md:col-start-3 md:row-start-2">
                  <Label htmlFor={ids.total} className={rowLabel}>
                    Harga total
                  </Label>
                  <MoneyInput
                    id={ids.total}
                    aria-label={`Harga total baris ${index + 1}`}
                    {...invalidProps(errorOf(ids.total), ids.total)}
                    value={row.lineTotal}
                    disabled={!item}
                    onChange={(lineTotal) => updateItem(row.key, { lineTotal })}
                  />
                  <FieldError id={ids.total} message={errorOf(ids.total)} />
                  {unitPrice !== null ? (
                    <p className="text-xs text-muted-foreground">
                      {formatPrice(Math.round(unitPrice * 100) / 100)} / {unitLabel}
                    </p>
                  ) : null}
                  {increase !== null ? (
                    <p className="flex items-start gap-1 text-xs font-medium text-warning">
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
                {/* Terakhir di urutan Tab (sesudah semua kolom baris ini); letaknya tetap di kanan atas. */}
                <Button
                  type="button"
                  variant="outline"
                  size="icon-lg"
                  className="size-11 md:col-start-4 md:row-start-1"
                  aria-label={`Hapus barang baris ${index + 1}`}
                  disabled={items.length === 1 || row.received}
                  onClick={() => removeItem(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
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
          id="purchase-add-item"
          type="button"
          variant="outline"
          className="h-11 self-start px-fib-2"
          onClick={addItem}
        >
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </SectionCard>

      <div className={cn(actionBarClass, "flex flex-col gap-fib-2")}>
        <FormError message={state && !state.ok ? state.message : null} />
        <div className="flex items-center justify-between gap-fib-3">
          <div className="text-sm">
            <p>
              Total nota <span className="font-semibold">{formatRupiah(totalAmount)}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Jumlah harga barang {formatRupiah(linesTotal)}
            </p>
          </div>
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
              disabled={pending || compressing || (initial !== null && !dirty)}
              onClick={handleSave}
            >
              <ButtonStatus pending={pending}>
                {initial ? "Simpan perubahan" : "Simpan pembelian"}
              </ButtonStatus>
            </Button>
          </div>
        </div>
      </div>

      <LeaveGuard
        when={dirty && !pending}
        title={initial ? "Perubahan pembelian belum disimpan" : "Pembelian belum disimpan"}
      />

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
                <div key={group.id}>
                  <p className="font-medium">
                    {receivedWarehouses.has(group.id)
                      ? `Sudah diterima ${group.name}`
                      : `Masuk ke ${group.name}`}
                  </p>
                  <ul className="list-disc pl-fib-3 text-muted-foreground">
                    {group.lines.map((line) => (
                      <li key={line.key} className={cn(line.mark && "text-warning")}>
                        {line.text}
                        {line.mark ? ` · ${line.mark}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {removedLines.length > 0 ? (
                <p className="text-warning">Dihapus: {removedLines.join(", ")}</p>
              ) : null}
              <p>
                Total nota <span className="font-medium">{formatRupiah(totalAmount)}</span>
              </p>
              <p>
                Jumlah harga barang <span className="font-medium">{formatRupiah(linesTotal)}</span>
              </p>
              {increases.length > 0 ? (
                <div className="flex items-start gap-1.5 rounded-lg bg-warning-soft p-fib-1 text-warning">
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
                <p className="flex items-start gap-1.5 rounded-lg bg-warning-soft p-fib-1 text-warning">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Total nota {noteDifference > 0 ? "lebih besar" : "lebih kecil"}{" "}
                  {formatRupiah(Math.abs(noteDifference))} dari jumlah harga barang. Periksa lagi
                  bila bukan karena ongkos atau potongan.
                </p>
              ) : null}
            </div>
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <Button onClick={submit}>Ya, simpan</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
