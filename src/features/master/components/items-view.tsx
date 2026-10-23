"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, PackageSearch, Plus, Search } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { ItemIcon } from "@/components/shared/item-icon";
import { NativeSelect } from "@/components/shared/native-select";
import { Pagination } from "@/components/shared/pagination";
import { PriceInput } from "@/components/shared/price-input";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  addPriceAction,
  createItemAction,
  setWarehouseItemsAction,
  updateItemAction,
} from "@/features/master/actions";
import { formatDateKey, formatPrice, formatQuantity, formatUnit } from "@/lib/format";
import { parseQuantity, rewriteQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import type { MasterItem } from "@/server/services/master-queries";

type Option = { id: number; name: string };

type ItemsViewProps = {
  items: MasterItem[];
  categories: Option[];
  warehouses: Option[];
  today: string;
};

const UNITS = ["liter", "kg", "gram", "pcs", "pack"] as const;

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

export function ItemStatusBadge({ status }: { status: string }) {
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

const PAGE_SIZE = 25;

function priceLabel(item: MasterItem) {
  if (!item.currentPrice) return "Belum ada harga";
  return `${formatPrice(Number(item.currentPrice.pricePerUnit))} / ${formatUnit(item.unit)}`;
}

// Daftar barang (spesifikasi 5.3). Setiap baris membuka rincian barang, tempat mengubah data,
// harga, gudang, dan menghapus barang.
export function ItemsView({ items, categories, warehouses, today }: ItemsViewProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (statusFilter === "all" || item.status === statusFilter) &&
        (categoryFilter === "all" || String(item.categoryId) === categoryFilter) &&
        (keyword === "" ||
          item.name.toLowerCase().includes(keyword) ||
          item.code.toLowerCase().includes(keyword)),
    );
  }, [items, query, categoryFilter, statusFilter]);
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <PageHeader
        title="Barang"
        description="Nama seragam, satu satuan per barang, harga per satuan dengan tanggal berlaku. Klik barang untuk melihat rinciannya."
      >
        <Button className="h-11 px-fib-2" onClick={() => setCreating(true)}>
          <Plus aria-hidden />
          Tambah barang
        </Button>
      </PageHeader>

      <SectionCard>
        <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari nama atau kode barang"
              aria-label="Cari barang"
              className="h-11 pr-10"
            />
            <Search
              className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </div>
          <div className="flex gap-fib-1 sm:ml-auto">
            <NativeSelect
              aria-label="Saring kategori"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                setPage(1);
              }}
              wrapperClassName="min-w-0 flex-1 sm:w-52 sm:flex-none"
            >
              <option value="all">Semua kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Saring status barang"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              wrapperClassName="min-w-0 flex-1 sm:w-44 sm:flex-none"
            >
              <option value="active">Barang aktif</option>
              <option value="inactive">Barang nonaktif</option>
              <option value="all">Semua status</option>
            </NativeSelect>
          </div>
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
                {[27, 11, 8, 18, 17, 9, 10].map((width, index) => (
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
                    Harga sekarang
                  </th>
                  <th scope="col" className={headCell}>
                    Gudang terdaftar
                  </th>
                  <th scope="col" className={headCell}>
                    Status
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">Rincian</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr
                    key={item.id}
                    className="cursor-pointer border-b transition-colors hover:bg-surface/60"
                    onClick={() => router.push(`/super/items/${item.id}`)}
                  >
                    <td className={bodyCell}>
                      <div className="flex items-center gap-fib-2">
                        <ItemIcon category={item.category} />
                        <div className="min-w-0">
                          <Link
                            href={`/super/items/${item.id}`}
                            className="block truncate font-medium hover:text-primary hover:underline"
                          >
                            {item.name}
                          </Link>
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
                        <span className="text-amber-700">Belum terdaftar</span>
                      ) : (
                        item.warehouses.map((entry) => entry.name).join(", ")
                      )}
                    </td>
                    <td className={bodyCell}>
                      <ItemStatusBadge status={item.status} />
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      <span className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
                        Rincian
                        <ChevronRight className="size-4" aria-hidden />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {visible.map((item) => (
                <li key={item.id} className="border-b last:border-0">
                  <Link
                    href={`/super/items/${item.id}`}
                    className="flex items-center justify-between gap-fib-2 py-fib-2"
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
                      <ItemStatusBadge status={item.status} />
                      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={filtered.length}
              onPageChange={setPage}
              noun="barang"
            />
          </>
        )}
      </SectionCard>

      <ItemFormDialog
        open={creating}
        item={null}
        categories={categories}
        warehouses={warehouses}
        today={today}
        onClose={() => setCreating(false)}
        onCreated={(itemId) => router.push(`/super/items/${itemId}`)}
      />
    </>
  );
}

// Tambah atau ubah data barang. Barang baru langsung diberi harga awal dan bisa didaftarkan ke
// beberapa gudang sekaligus (spesifikasi 3.3).
export function ItemFormDialog({
  open,
  item,
  categories,
  warehouses,
  today,
  onClose,
  onCreated,
}: {
  open: boolean;
  item: MasterItem | null;
  categories: Option[];
  warehouses: Option[];
  today: string;
  onClose: () => void;
  onCreated?: (itemId: number) => void;
}) {
  const unitLocked = Boolean(item?.hasMovements);

  return (
    <FormDialog<{ itemId: number } | undefined>
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={item ? `Ubah ${item.name}` : "Tambah barang"}
      action={item ? updateItemAction : createItemAction}
      onSuccess={(data) => {
        if (data) onCreated?.(data.itemId);
      }}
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
        <fieldset className="flex flex-col gap-fib-1">
          <legend className="mb-fib-1 text-sm font-medium">Daftarkan ke gudang</legend>
          <div className="flex flex-wrap gap-x-fib-3 gap-y-fib-1">
            {warehouses.map((warehouse) => (
              <label key={warehouse.id} className="flex items-center gap-fib-1 text-sm">
                <input
                  type="checkbox"
                  name="warehouse"
                  value={warehouse.id}
                  defaultChecked
                  className="size-5 accent-primary"
                />
                {warehouse.name}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Barang muncul di stok dan rekap stok gudang yang dicentang. Stok minimum bisa diatur di
            rincian barang.
          </p>
        </fieldset>
      )}
      {item ? null : (
        <div className="grid gap-fib-2 sm:grid-cols-2">
          <Field
            label="Harga per satuan (opsional)"
            htmlFor="item-price"
            hint="Titik untuk ribuan, koma untuk desimal. Contoh: 17.000"
          >
            <PriceInput id="item-price" name="pricePerUnit" />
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

export function PriceDialog({
  item,
  today,
  onClose,
}: {
  item: MasterItem | null;
  today: string;
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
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
                    {formatPrice(Number(entry.pricePerUnit))} / {formatUnit(item.unit)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="grid gap-fib-2 sm:grid-cols-2">
            <Field label={`Harga baru per ${formatUnit(item.unit)}`} htmlFor="price-value">
              <PriceInput id="price-value" name="pricePerUnit" required />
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

export function WarehousesDialog({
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
      description="Barang yang terdaftar muncul di daftar stok dan rekap stok gudang itu. Stok di bawah minimum akan ditandai."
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
  const parsed = parseQuantity(minStock, { wholeOnly: unit === "pcs" });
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
            onBlur={() => setMinStock(rewriteQuantity(minStock))}
            disabled={!checked}
            aria-invalid={checked && parsed.kind === "invalid"}
            className="h-11 pr-14 text-right tabular-nums"
          />
          <span className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground">
            {formatUnit(unit)}
          </span>
        </div>
        {checked && parsed.kind === "invalid" ? (
          <span className="text-xs text-destructive">{parsed.message}</span>
        ) : checked && parsed.kind === "valid" ? (
          <span className="text-xs text-muted-foreground">
            Minimum {formatQuantity(parsed.value, formatUnit(unit))}
          </span>
        ) : null}
      </div>
    </li>
  );
}
