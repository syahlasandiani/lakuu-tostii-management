"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";

import { ButtonStatus } from "@/components/shared/button-status";
import { DateField } from "@/components/shared/date-field";
import { Field } from "@/components/shared/field";
import { FieldError, invalidProps } from "@/components/shared/field-error";
import { FormError } from "@/components/shared/form-error";
import { ItemCombobox } from "@/components/shared/item-combobox";
import { QuantityField } from "@/components/shared/quantity-field";
import { Select } from "@/components/shared/select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { recordWasteAction, wasteStockAction } from "@/features/waste/actions";
import { formatQuantity, formatUnit } from "@/lib/format";
import { emptyQuantityEntry, resolveQuantityEntry, type QuantityEntry } from "@/lib/quantity-entry";
import { wasteReasonOptions } from "@/lib/waste";
import type { WasteLocation, WasteStock } from "@/server/services/waste-queries";

// Catat waste satu kejadian: lokasi (hanya Super Admin yang memilih), tanggal, barang, jumlah,
// kategori, dan catatan. Admin outlet memilih hari ini atau kemarin; Super Admin tanggal mana pun
// sampai hari ini. Setelah tersimpan, barang dan jumlah dikosongkan untuk kejadian berikutnya.
type WasteFormProps = {
  locations: WasteLocation[];
  // Pilihan tanggal untuk admin outlet; null berarti tanggal bebas sampai hari ini (Super Admin).
  dates: { value: string; label: string }[] | null;
  today: string;
  // Stok lokasi pertama pada tanggal pertama; lokasi atau tanggal lain dibaca saat dipilih.
  initialStock: WasteStock;
};

// Tombol di kanan atas halaman yang membuka form dalam dialog, sama seperti cara menambah data di
// halaman lain (keputusan 18 Desember 2026), untuk Super Admin dan admin outlet (20 Desember 2026).
// Dialog tertutup setelah tersimpan. disabled: admin outlet yang rekap hari ini dan kemarinnya sudah
// dikirim.
export function WasteDialogButton({
  disabled = false,
  ...props
}: WasteFormProps & { disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="h-11 px-fib-2" disabled={disabled} onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        Catat barang terbuang
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Catat barang terbuang</DialogTitle>
          </DialogHeader>
          <WasteFields {...props} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function WasteFields({
  locations,
  dates,
  today,
  initialStock,
  onDone,
}: WasteFormProps & {
  // Dalam dialog: menutup dialog (Batal atau setelah tersimpan).
  onDone?: () => void;
}) {
  const [warehouseId, setWarehouseId] = useState(String(locations[0]?.id ?? ""));
  const [date, setDate] = useState(dates?.[0]?.value ?? today);
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState<QuantityEntry>(emptyQuantityEntry);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  // Setelah tombol ditekan, kolom yang belum benar ditandai dengan pesannya masing-masing.
  const [attempted, setAttempted] = useState(false);
  const [pending, startTransition] = useTransition();

  // Stok per lokasi dan tanggal: batas yang sama dengan pemeriksaan server (stok akhir tanggal itu).
  const stockKey = `${warehouseId}|${date}`;
  const [stocks, setStocks] = useState<Record<string, WasteStock>>(() => ({
    [`${String(locations[0]?.id ?? "")}|${dates?.[0]?.value ?? today}`]: initialStock,
  }));
  const stock = stocks[stockKey] ?? null;

  function loadStock(key: string) {
    const [warehouse, day] = key.split("|");
    return wasteStockAction(Number(warehouse), day).then((result) => {
      if (result.ok) setStocks((current) => ({ ...current, [key]: result.data }));
    });
  }

  useEffect(() => {
    if (stocks[stockKey] || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    void loadStock(stockKey);
  }, [stockKey, stocks, date]);

  const location = locations.find((entry) => String(entry.id) === warehouseId) ?? locations[0];
  const item = location?.items.find((entry) => String(entry.id) === itemId) ?? null;
  const options = useMemo(
    () =>
      (location?.items ?? []).map((entry) => ({
        value: String(entry.id),
        label: entry.name,
        hint: stock
          ? `Stok ${formatQuantity(Number(stock[entry.id] ?? 0), formatUnit(entry.unit))}`
          : undefined,
        keywords: `${entry.code} ${entry.category}`,
      })),
    [location, stock],
  );
  const parsed = resolveQuantityEntry(quantity, { wholeOnly: item?.unit === "pcs" });
  const itemStock = item && stock ? Number(stock[item.id] ?? 0) : null;
  const overStock = itemStock !== null && parsed.kind === "ready" && parsed.value > itemStock;
  const itemError = attempted && !item ? "Pilih barang." : undefined;
  const quantityMessage = overStock
    ? "Melebihi stok."
    : attempted &&
        item &&
        (parsed.kind === "empty" || (parsed.kind === "ready" && parsed.value <= 0))
      ? "Isi jumlah lebih dari 0."
      : quantityError;
  const reasonError = attempted && reason === "" ? "Pilih kategori." : undefined;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAttempted(true);
    // Kursor pindah ke kolom pertama yang belum benar.
    const firstInvalid = !item
      ? "waste-item"
      : parsed.kind !== "ready" || parsed.value <= 0 || overStock
        ? "waste-quantity"
        : reason === ""
          ? "waste-reason"
          : null;
    if (firstInvalid || !item || parsed.kind !== "ready") {
      if (firstInvalid) document.getElementById(firstInvalid)?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await recordWasteAction({
        date,
        warehouseId: Number(warehouseId),
        itemId: item.id,
        quantity: parsed.text,
        reason,
        note: note.trim() || null,
      });
      if (!result.ok) {
        if (result.code === "WASTE_EXCEEDS_STOCK") {
          // Stok berubah sejak dibaca: baca ulang supaya keterangan stok di bawah Jumlah benar.
          setQuantityError("Melebihi stok.");
          await loadStock(stockKey);
          return;
        }
        setError(result.message);
        return;
      }
      await loadStock(stockKey);
      toast.success(
        `Barang terbuang ${item.name} ${formatQuantity(parsed.value, formatUnit(item.unit))} tercatat.`,
      );
      setAttempted(false);
      setItemId("");
      setQuantity(emptyQuantityEntry);
      setNote("");
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-fib-3">
      <div className="grid gap-fib-3 sm:grid-cols-2">
        {locations.length > 1 ? (
          <Field label="Lokasi" htmlFor="waste-location">
            <Select
              id="waste-location"
              value={warehouseId}
              onChange={(event) => {
                setWarehouseId(event.target.value);
                setItemId("");
                setQuantityError(null);
              }}
            >
              {locations.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Tanggal" htmlFor="waste-date">
          {dates ? (
            <Select
              id="waste-date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setQuantityError(null);
              }}
            >
              {dates.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </Select>
          ) : (
            <DateField
              id="waste-date"
              max={today}
              value={date}
              onChange={(value) => {
                setDate(value);
                setQuantityError(null);
              }}
            />
          )}
        </Field>
        <Field label="Barang" htmlFor="waste-item">
          <ItemCombobox
            id="waste-item"
            invalid={Boolean(itemError)}
            aria-describedby={itemError ? "waste-item-error" : undefined}
            value={itemId}
            onChange={(value) => {
              setItemId(value);
              setQuantityError(null);
            }}
            options={options}
            placeholder="Cari nama atau kode barang"
            aria-label="Barang"
            disabled={pending}
          />
          <FieldError id="waste-item" message={itemError} />
        </Field>
        <Field label="Jumlah" htmlFor="waste-quantity">
          <QuantityField
            id="waste-quantity"
            label="Jumlah terbuang"
            entry={quantity}
            onChange={(entry) => {
              setQuantity(entry);
              setQuantityError(null);
            }}
            unit={item?.unit ?? ""}
            disabled={pending || !item}
            error={quantityMessage}
            hint={
              item && itemStock !== null
                ? `Stok ${formatQuantity(itemStock, formatUnit(item.unit))}`
                : null
            }
          />
        </Field>
        <Field label="Kategori" htmlFor="waste-reason">
          <Select
            id="waste-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            {...invalidProps(reasonError, "waste-reason")}
          >
            <option value="">Pilih kategori</option>
            {wasteReasonOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <FieldError id="waste-reason" message={reasonError} />
        </Field>
        <Field label="Catatan" htmlFor="waste-note">
          <Input
            id="waste-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            autoComplete="off"
            className="h-11"
          />
        </Field>
      </div>
      <FormError message={error} />
      <div className="flex justify-end gap-fib-1">
        {onDone ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-fib-3"
            disabled={pending}
            onClick={onDone}
          >
            Batal
          </Button>
        ) : null}
        <Button type="submit" className="h-11 px-fib-3" disabled={pending}>
          <ButtonStatus pending={pending}>Catat barang terbuang</ButtonStatus>
        </Button>
      </div>
    </form>
  );
}
