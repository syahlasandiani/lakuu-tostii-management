"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileUp, MoreHorizontal, PackageSearch, Plus, Search } from "lucide-react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { ItemIcon } from "@/components/shared/item-icon";
import { MoneyInput } from "@/components/shared/money-input";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  addPriceAction,
  createCategoryAction,
  createItemAction,
  setItemActiveAction,
  setWarehouseItemsAction,
  updateItemAction,
} from "@/features/master/actions";
import { formatDateKey, formatQuantity, formatRupiah, formatUnit } from "@/lib/format";
import { parseQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import type { MasterItem } from "@/server/services/master-queries";

type Option = { id: number; name: string };

type ItemsViewProps = {
  items: MasterItem[];
  categories: Option[];
  warehouses: Option[];
  today: string;
};

const UNITS = ["liter", "ml", "kg", "gram", "pcs", "pack"] as const;

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; item: MasterItem }
  | { kind: "price"; item: MasterItem }
  | { kind: "warehouses"; item: MasterItem }
  | { kind: "status"; item: MasterItem }
  | { kind: "category" }
  | null;

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

function StatusBadge({ status }: { status: string }) {
  const active = status === "active";
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        active ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-700",
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", active ? "bg-emerald-600" : "bg-zinc-500")}
        aria-hidden
      />
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function priceLabel(item: MasterItem) {
  if (!item.currentPrice) return "Belum ada harga";
  return `${formatRupiah(Number(item.currentPrice.pricePerUnit))} / ${formatUnit(item.unit)}`;
}

function RowMenu({ item, onOpen }: { item: MasterItem; onOpen: (state: DialogState) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={`Tindakan untuk ${item.name}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => onOpen({ kind: "edit", item })}>
          Ubah data barang
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onOpen({ kind: "price", item })}>Harga</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onOpen({ kind: "warehouses", item })}>
          Gudang dan stok minimum
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onOpen({ kind: "status", item })}>
          {item.status === "active" ? "Nonaktifkan" : "Aktifkan kembali"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ItemsView({ items, categories, warehouses, today }: ItemsViewProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [dialog, setDialog] = useState<DialogState>(null);
  const close = () => setDialog(null);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (statusFilter === "all" || item.status === statusFilter) &&
        (keyword === "" ||
          item.name.toLowerCase().includes(keyword) ||
          item.code.toLowerCase().includes(keyword)),
    );
  }, [items, query, statusFilter]);

  return (
    <>
      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-xl">Barang</h1>
        <div className="flex flex-wrap gap-fib-1">
          <Button asChild variant="outline" className="h-11 px-fib-2">
            <Link href="/super/master/items/import">
              <FileUp aria-hidden />
              Impor Excel
            </Link>
          </Button>
          <Button
            variant="outline"
            className="h-11 px-fib-2"
            onClick={() => setDialog({ kind: "category" })}
          >
            Tambah kategori
          </Button>
          <Button className="h-11 px-fib-2" onClick={() => setDialog({ kind: "create" })}>
            <Plus aria-hidden />
            Tambah barang
          </Button>
        </div>
      </div>

      <SectionCard>
        <div className="flex gap-fib-1">
          <div className="relative min-w-0 flex-1 lg:max-w-80">
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama atau kode barang"
              aria-label="Cari barang"
              className="h-11 pr-10"
            />
            <Search
              className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </div>
          <NativeSelect
            aria-label="Filter status barang"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            wrapperClassName="w-40 shrink-0"
          >
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
            <option value="all">Semua status</option>
          </NativeSelect>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            plain
            icon={PackageSearch}
            title="Tidak ada barang yang cocok"
            description="Coba kata kunci atau filter lain."
          />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[30, 13, 9, 18, 18, 9, 3].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-surface">
                  <th scope="col" className={headCell}>
                    Barang
                  </th>
                  <th scope="col" className={headCell}>
                    Kategori
                  </th>
                  <th scope="col" className={headCell}>
                    Satuan
                  </th>
                  <th scope="col" className={headCell}>
                    Harga berlaku
                  </th>
                  <th scope="col" className={headCell}>
                    Gudang
                  </th>
                  <th scope="col" className={headCell}>
                    Status
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">Tindakan</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id} className="border-b transition-colors hover:bg-surface/60">
                    <td className={bodyCell}>
                      <div className="flex items-center gap-fib-2">
                        <ItemIcon category={item.category} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">{item.code}</p>
                        </div>
                      </div>
                    </td>
                    <td className={bodyCell}>{item.category}</td>
                    <td className={bodyCell}>{formatUnit(item.unit)}</td>
                    <td className={bodyCell}>
                      <p>{priceLabel(item)}</p>
                      {item.currentPrice ? (
                        <p className="text-xs text-muted-foreground">
                          sejak {formatDateKey(item.currentPrice.effectiveFrom)}
                        </p>
                      ) : null}
                    </td>
                    <td className={cn(bodyCell, "truncate")}>
                      {item.warehouses.length === 0 ? (
                        <span className="text-muted-foreground">Belum terdaftar</span>
                      ) : (
                        item.warehouses.map((entry) => entry.name).join(", ")
                      )}
                    </td>
                    <td className={bodyCell}>
                      <StatusBadge status={item.status} />
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      <RowMenu item={item} onOpen={setDialog} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {filtered.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0"
                >
                  <div className="flex min-w-0 items-center gap-fib-2">
                    <ItemIcon category={item.category} />
                    <div className="flex min-w-0 flex-col gap-0.5 leading-tight">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.code} · {item.category} · {formatUnit(item.unit)}
                      </p>
                      <p className="text-xs text-muted-foreground">{priceLabel(item)}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <StatusBadge status={item.status} />
                    <RowMenu item={item} onOpen={setDialog} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <ItemFormDialog
        state={dialog?.kind === "create" || dialog?.kind === "edit" ? dialog : null}
        categories={categories}
        today={today}
        onClose={close}
      />
      <PriceDialog
        item={dialog?.kind === "price" ? dialog.item : null}
        today={today}
        onClose={close}
      />
      <WarehousesDialog
        item={dialog?.kind === "warehouses" ? dialog.item : null}
        warehouses={warehouses}
        onClose={close}
      />
      <ConfirmDialog
        successMessage="Status barang diperbarui."
        open={dialog?.kind === "status"}
        onOpenChange={(open) => !open && close()}
        title={
          dialog?.kind === "status" && dialog.item.status === "active"
            ? "Nonaktifkan barang?"
            : "Aktifkan kembali barang?"
        }
        description={
          dialog?.kind === "status" && dialog.item.status === "active"
            ? `${dialog.item.name} tidak bisa dipakai di transaksi baru. Riwayatnya tetap tersimpan.`
            : "Barang bisa dipakai lagi di transaksi baru."
        }
        confirmLabel={
          dialog?.kind === "status" && dialog.item.status === "active" ? "Nonaktifkan" : "Aktifkan"
        }
        destructive={dialog?.kind === "status" && dialog.item.status === "active"}
        onConfirm={() =>
          dialog?.kind === "status"
            ? setItemActiveAction(dialog.item.id, dialog.item.status !== "active")
            : Promise.resolve({ ok: true, data: undefined })
        }
      />
      <FormDialog
        open={dialog?.kind === "category"}
        onOpenChange={(open) => !open && close()}
        title="Tambah kategori"
        action={createCategoryAction}
        submitLabel="Simpan kategori"
        successMessage="Kategori ditambahkan."
      >
        <Field label="Nama kategori" htmlFor="category-name">
          <Input id="category-name" name="name" required autoComplete="off" className="h-11" />
        </Field>
      </FormDialog>
    </>
  );
}

function ItemFormDialog({
  state,
  categories,
  today,
  onClose,
}: {
  state: { kind: "create" } | { kind: "edit"; item: MasterItem } | null;
  categories: Option[];
  today: string;
  onClose: () => void;
}) {
  const [price, setPrice] = useState<number | null>(null);
  const item = state?.kind === "edit" ? state.item : null;
  const unitLocked = Boolean(item?.hasMovements);

  return (
    <FormDialog
      open={state !== null}
      onOpenChange={(open) => {
        if (!open) {
          setPrice(null);
          onClose();
        }
      }}
      title={item ? `Ubah ${item.name}` : "Tambah barang"}
      action={item ? updateItemAction : createItemAction}
      submitLabel={item ? "Simpan perubahan" : "Simpan barang"}
      successMessage={item ? "Perubahan barang disimpan." : "Barang ditambahkan."}
    >
      {item ? <input type="hidden" name="itemId" value={item.id} /> : null}
      <div className="grid gap-fib-2 sm:grid-cols-[38.2fr_61.8fr]">
        <Field label="Kode" htmlFor="item-code">
          <Input
            id="item-code"
            name="code"
            defaultValue={item?.code}
            required
            autoComplete="off"
            className="h-11 uppercase"
          />
        </Field>
        <Field label="Nama barang" htmlFor="item-name">
          <Input
            id="item-name"
            name="name"
            defaultValue={item?.name}
            required
            autoComplete="off"
            className="h-11"
          />
        </Field>
      </div>
      <div className="grid gap-fib-2 sm:grid-cols-2">
        <Field label="Kategori" htmlFor="item-category">
          <NativeSelect
            id="item-category"
            name="categoryId"
            defaultValue={item?.categoryId ?? ""}
            required
          >
            <option value="" disabled>
              Pilih kategori
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label="Satuan"
          htmlFor="item-unit"
          hint={
            unitLocked
              ? "Terkunci karena barang sudah punya riwayat stok."
              : "Satu satuan untuk semua gudang."
          }
        >
          {/* Select yang dinonaktifkan tidak ikut terkirim, jadi nilainya dikirim lewat input tersembunyi. */}
          <NativeSelect
            id="item-unit"
            name={unitLocked ? undefined : "unit"}
            defaultValue={item?.unit ?? ""}
            required
            disabled={unitLocked}
          >
            <option value="" disabled>
              Pilih satuan
            </option>
            {UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {formatUnit(unit)}
              </option>
            ))}
          </NativeSelect>
          {unitLocked && item ? <input type="hidden" name="unit" value={item.unit} /> : null}
        </Field>
      </div>
      {item ? null : (
        <div className="grid gap-fib-2 sm:grid-cols-2">
          <Field
            label="Harga per satuan"
            htmlFor="item-price"
            hint="Hanya terlihat oleh Super Admin."
          >
            <MoneyInput id="item-price" name="pricePerUnit" value={price} onChange={setPrice} />
          </Field>
          <Field label="Berlaku mulai" htmlFor="item-price-date">
            <Input
              id="item-price-date"
              name="priceEffectiveFrom"
              type="date"
              defaultValue={today}
              required
              className="h-11"
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}

function PriceDialog({
  item,
  today,
  onClose,
}: {
  item: MasterItem | null;
  today: string;
  onClose: () => void;
}) {
  const [price, setPrice] = useState<number | null>(null);

  return (
    <FormDialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) {
          setPrice(null);
          onClose();
        }
      }}
      title={item ? `Harga ${item.name}` : "Harga"}
      description="Harga baru ditambahkan dengan tanggal berlaku. Harga lama tidak diubah, jadi laporan bulan lalu tetap memakai harga lamanya."
      action={addPriceAction}
      submitLabel="Tambah harga"
      successMessage="Harga baru disimpan."
    >
      {item ? (
        <>
          <input type="hidden" name="itemId" value={item.id} />
          {item.prices.length > 0 ? (
            <ul className="flex flex-col rounded-lg border">
              {item.prices.map((entry) => (
                <li
                  key={entry.effectiveFrom}
                  className="flex items-center justify-between border-b px-fib-2 py-fib-1 text-sm last:border-0"
                >
                  <span className="text-muted-foreground">
                    Mulai {formatDateKey(entry.effectiveFrom)}
                  </span>
                  <span className="font-medium">
                    {formatRupiah(Number(entry.pricePerUnit))} / {formatUnit(item.unit)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="grid gap-fib-2 sm:grid-cols-2">
            <Field label={`Harga baru per ${formatUnit(item.unit)}`} htmlFor="price-value">
              <MoneyInput id="price-value" name="pricePerUnit" value={price} onChange={setPrice} />
            </Field>
            <Field label="Berlaku mulai" htmlFor="price-date">
              <Input
                id="price-date"
                name="effectiveFrom"
                type="date"
                defaultValue={today}
                required
                className="h-11"
              />
            </Field>
          </div>
        </>
      ) : null}
    </FormDialog>
  );
}

function WarehousesDialog({
  item,
  warehouses,
  onClose,
}: {
  item: MasterItem | null;
  warehouses: Option[];
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
      title={item ? `Gudang untuk ${item.name}` : "Gudang"}
      description="Gudang yang dicentang menampilkan barang ini di daftar stok dan Cek Stok-nya. Stok di bawah minimum ditandai."
      action={setWarehouseItemsAction}
      submitLabel="Simpan"
      successMessage="Gudang barang disimpan."
    >
      {item ? (
        <>
          <input type="hidden" name="itemId" value={item.id} />
          <ul className="flex flex-col gap-fib-1">
            {warehouses.map((warehouse) => (
              <WarehouseRow
                key={warehouse.id}
                warehouse={warehouse}
                unit={item.unit}
                current={item.warehouses.find((entry) => entry.warehouseId === warehouse.id)}
              />
            ))}
          </ul>
        </>
      ) : null}
    </FormDialog>
  );
}

function WarehouseRow({
  warehouse,
  unit,
  current,
}: {
  warehouse: Option;
  unit: string;
  current?: { minStock: string };
}) {
  const [checked, setChecked] = useState(Boolean(current));
  const [minStock, setMinStock] = useState(current ? current.minStock.replace(".", ",") : "0");
  const parsed = parseQuantity(minStock);
  const inputId = `min-stock-${warehouse.id}`;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_10rem] items-center gap-fib-2 rounded-lg border p-fib-2">
      <label className="flex items-center gap-fib-1 text-sm font-medium">
        <input
          type="checkbox"
          name="warehouse"
          value={warehouse.id}
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
          className="size-5 accent-primary"
        />
        {warehouse.name}
      </label>
      <div className="flex flex-col gap-0.5">
        <label htmlFor={inputId} className="sr-only">
          Stok minimum di {warehouse.name}
        </label>
        <div className="relative">
          <Input
            id={inputId}
            name={`minStock-${warehouse.id}`}
            inputMode="decimal"
            value={minStock}
            onChange={(event) => setMinStock(event.target.value)}
            disabled={!checked}
            className="h-11 pr-14"
          />
          <span className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground">
            {formatUnit(unit)}
          </span>
        </div>
        {checked && parsed.kind === "valid" ? (
          <span className="text-xs text-muted-foreground">
            Minimum {formatQuantity(parsed.value, formatUnit(unit))}
          </span>
        ) : null}
      </div>
    </li>
  );
}
