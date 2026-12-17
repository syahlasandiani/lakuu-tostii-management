"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, PackageSearch, Plus, Search } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { ItemIcon } from "@/components/shared/item-icon";
import { Select } from "@/components/shared/select";
import { Pagination } from "@/components/shared/pagination";
import { PriceInput } from "@/components/shared/price-input";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  addPriceAction,
  setWarehouseItemsAction,
  updateItemAction,
} from "@/features/master/actions";
import { ExpirySwitch } from "@/features/master/components/expiry-switch";
import { formatDateKey, formatPrice, formatQuantity, formatUnit } from "@/lib/format";
import { SUGGEST_WINDOW_DAYS } from "@/lib/stock-suggestion";
import { parseQuantity, rewriteQuantity } from "@/lib/quantity";
import { cn } from "@/lib/utils";
import { ITEM_UNITS } from "@/features/master/units";
import type { MasterItem, StockSuggestion } from "@/server/services/master-queries";
import { StatusBadge } from "@/components/shared/status-badge";
import { headCell, headRow, bodyCell } from "@/components/shared/table-styles";

type Option = { id: number; name: string; type?: string };

type ItemsViewProps = {
  items: MasterItem[];
  categories: Option[];
  warehouses: Option[];
  today: string;
  // Saringan awal dari alamat (?q=&category=&status=), supaya kembali dari rincian barang tidak mengulang.
  initialQuery?: string;
  initialCategory?: string;
  initialStatus?: string;
};

// Barang nonaktif: sudah dihapus tetapi punya riwayat stok, jadi disimpan dan disembunyikan.
// Barang yang masih dipakai tidak diberi label, supaya daftar tidak penuh tulisan "Aktif".
export function ItemStatusBadge({ status }: { status: string }) {
  return status === "active" ? null : <StatusBadge tone="holiday" label="Nonaktif" />;
}

function priceLabel(item: MasterItem) {
  if (!item.currentPrice) return "Belum ada harga";
  return `${formatPrice(Number(item.currentPrice.pricePerUnit))} / ${formatUnit(item.unit)}`;
}

// Daftar barang (spesifikasi 5.3). Setiap baris membuka rincian barang, tempat mengubah data,
// harga, gudang, dan menghapus barang.
// Gudang tempat barang terdaftar: "Semua gudang" bila di semuanya, selain itu nama-namanya
// (paling banyak tiga, sisanya dihitung), supaya baris tidak memanjang saat gudang bertambah.
function registeredLabel(registered: string[], total: number) {
  if (registered.length === total) return "Semua gudang";
  if (registered.length <= 3) return registered.join(", ");
  return `${registered.slice(0, 2).join(", ")} dan ${registered.length - 2} gudang lainnya`;
}

export function ItemsView({
  items,
  categories,
  warehouses,
  initialQuery = "",
  initialCategory = "all",
  initialStatus = "active",
}: ItemsViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Saringan ditulis ke alamat tanpa memuat ulang halaman; nilai bawaan tidak ditulis.
  function remember(next: { q?: string; category?: string; status?: string }) {
    const params = new URLSearchParams();
    const q = (next.q ?? query).trim();
    const category = next.category ?? categoryFilter;
    const status = next.status ?? statusFilter;
    if (q) params.set("q", q);
    if (category !== "all") params.set("category", category);
    if (status !== "active") params.set("status", status);
    const text = params.toString();
    window.history.replaceState(null, "", text ? `?${text}` : window.location.pathname);
  }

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
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <>
      <PageHeader title="Data Master">
        <Button asChild className="h-11 px-fib-2">
          <Link href="/super/items/new">
            <Plus aria-hidden />
            Tambah barang
          </Link>
        </Button>
      </PageHeader>
      <SectionTabs section="master" />

      <SectionCard>
        <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center">
          <div className="flex gap-fib-1">
            <Select
              aria-label="Saring kategori"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                remember({ category: event.target.value });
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
            </Select>
            <Select
              aria-label="Saring status barang"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                remember({ status: event.target.value });
                setPage(1);
              }}
              wrapperClassName="min-w-0 flex-1 sm:w-44 sm:flex-none"
            >
              <option value="active">Barang aktif</option>
              <option value="inactive">Barang nonaktif</option>
              <option value="all">Semua barang</option>
            </Select>
          </div>
          <div className="relative min-w-0 sm:ml-auto sm:w-80">
            <Input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                remember({ q: event.target.value });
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
        </div>

        {filtered.length === 0 ? (
          <EmptyState plain icon={PackageSearch} title="Tidak ada barang yang cocok" />
        ) : (
          <>
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                {[28, 18, 8, 19, 17, 10].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className={headRow}>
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
                    <span className="sr-only">Rincian</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => (
                  <tr
                    key={item.id}
                    className="relative border-b transition-colors hover:bg-surface/60"
                  >
                    <td className={bodyCell}>
                      <div className="flex items-center gap-fib-2">
                        <ItemIcon category={item.category} />
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-fib-1">
                            <Link
                              href={`/super/items/${item.id}`}
                              className="block truncate font-medium hover:text-primary hover:underline"
                            >
                              {item.name}
                            </Link>
                            <ItemStatusBadge status={item.status} />
                          </div>
                          <p className="text-xs text-muted-foreground">{item.code}</p>
                        </div>
                      </div>
                    </td>
                    <td className={bodyCell}>{item.category}</td>
                    <td className={bodyCell}>{formatUnit(item.unit)}</td>
                    <td className={bodyCell}>
                      <p>{priceLabel(item)}</p>
                      {item.currentPrice ? (
                        <p className="text-xs whitespace-nowrap text-muted-foreground">
                          {item.currentPrice.source === "purchase" ? "dibeli" : "sejak"}{" "}
                          {formatDateKey(item.currentPrice.effectiveFrom)}
                        </p>
                      ) : null}
                    </td>
                    <td className={bodyCell}>
                      {item.warehouses.length === 0 ? (
                        <span className="text-warning">Belum terdaftar</span>
                      ) : (
                        registeredLabel(
                          item.warehouses.map((entry) => entry.name),
                          warehouses.length,
                        )
                      )}
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      {/* Seluruh baris bisa diklik lewat tautan yang membentang. */}
                      <Link
                        href={`/super/items/${item.id}`}
                        aria-label={`Rincian ${item.name}`}
                        className="inline-flex items-center gap-0.5 text-sm font-medium text-primary after:absolute after:inset-0"
                      >
                        Rincian
                        <ChevronRight className="size-4" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Pagination
              page={page}
              pageSize={pageSize}
              total={filtered.length}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              noun="barang"
            />
          </>
        )}
      </SectionCard>
    </>
  );
}

// Ubah data barang (kode, nama, kategori, satuan, wajib tanggal kedaluwarsa). Barang baru ditambah lewat halaman
// /super/items/new.
export function ItemFormDialog({
  open,
  item,
  categories,
  onClose,
}: {
  open: boolean;
  item: MasterItem;
  categories: Option[];
  onClose: () => void;
}) {
  const unitLocked = item.hasMovements;
  const [requiresExpiry, setRequiresExpiry] = useState(item.requiresExpiry);

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`Ubah ${item.name}`}
      action={updateItemAction}
      submitLabel="Simpan perubahan"
      successMessage="Perubahan barang disimpan."
    >
      <input type="hidden" name="itemId" value={item.id} />
      <div className="grid gap-fib-2 sm:grid-cols-[38.2fr_61.8fr]">
        <Field label="Kode" htmlFor="item-code">
          <Input
            id="item-code"
            name="code"
            defaultValue={item.code}
            required
            autoComplete="off"
            className="h-11 uppercase"
          />
        </Field>
        <Field label="Nama barang" htmlFor="item-name">
          <Input
            id="item-name"
            name="name"
            defaultValue={item.name}
            required
            autoComplete="off"
            className="h-11"
          />
        </Field>
      </div>
      <div className="grid gap-fib-2 sm:grid-cols-2">
        <Field label="Kategori" htmlFor="item-category">
          <Select id="item-category" name="categoryId" defaultValue={item.categoryId} required>
            <option value="" disabled>
              Pilih kategori
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Satuan"
          htmlFor="item-unit"
          hint={unitLocked ? "Terkunci, sudah ada riwayat stok." : undefined}
        >
          {/* Select yang dinonaktifkan tidak ikut terkirim, jadi nilainya dikirim lewat input tersembunyi. */}
          <Select
            id="item-unit"
            name={unitLocked ? undefined : "unit"}
            defaultValue={item.unit}
            required
            disabled={unitLocked}
          >
            <option value="" disabled>
              Pilih satuan
            </option>
            {ITEM_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {formatUnit(unit)}
              </option>
            ))}
          </Select>
          {unitLocked ? <input type="hidden" name="unit" value={item.unit} /> : null}
        </Field>
      </div>
      <ExpirySwitch checked={requiresExpiry} onChange={setRequiresExpiry} />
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
            <Field
              label="Berlaku mulai"
              htmlFor="price-date"
              requiredMessage="Isi tanggal mulai berlaku."
            >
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
  suggestions = [],
  onClose,
}: {
  item: MasterItem | null;
  warehouses: Option[];
  // Saran stok minimum dan target outlet dari pemakaian (src/lib/stock-suggestion.ts).
  suggestions?: StockSuggestion[];
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
      title={item ? `Gudang untuk ${item.name}` : "Gudang"}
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
                suggestion={suggestions.find((entry) => entry.warehouseId === warehouse.id)}
              />
            ))}
          </ul>
        </>
      ) : null}
    </FormDialog>
  );
}

// Satu lokasi: dicentang bila barang dikelola di sana, dengan stok minimum. Outlet juga punya target
// (stok yang diinginkan, untuk saran jumlah permintaan); boleh kosong. Pusat tanpa target.
function WarehouseRow({
  warehouse,
  unit,
  current,
  suggestion,
}: {
  warehouse: Option;
  unit: string;
  current?: { minStock: string; targetStock: string | null };
  suggestion?: StockSuggestion;
}) {
  const [checked, setChecked] = useState(Boolean(current));
  const [minStock, setMinStock] = useState(current ? current.minStock.replace(".", ",") : "0");
  const [target, setTarget] = useState(current?.targetStock?.replace(".", ",") ?? "");
  const wholeOnly = unit === "pcs";
  const parsedMin = parseQuantity(minStock, { wholeOnly });
  const parsedTarget = parseQuantity(target, { wholeOnly });
  const central = warehouse.type === "central";
  // Target hanya untuk outlet (saran jumlah permintaan); Pusat cukup stok minimum.
  const targetError = central
    ? null
    : parsedTarget.kind === "invalid"
      ? parsedTarget.message
      : parsedTarget.kind === "valid" &&
          parsedMin.kind === "valid" &&
          parsedTarget.value < parsedMin.value
        ? "Target tidak boleh di bawah minimum."
        : null;

  const field = (props: {
    id: string;
    name: string;
    label: string;
    value: string;
    placeholder?: string;
    invalid: boolean;
    onChange: (value: string) => void;
  }) => (
    <div className="flex flex-col gap-0.5">
      <label htmlFor={props.id} className="text-xs text-muted-foreground">
        {props.label}
      </label>
      <div className="relative">
        <Input
          id={props.id}
          name={props.name}
          inputMode="decimal"
          value={props.value}
          placeholder={props.placeholder}
          onChange={(event) => props.onChange(event.target.value)}
          onBlur={() => props.onChange(rewriteQuantity(props.value))}
          disabled={!checked}
          aria-invalid={checked && props.invalid}
          className="h-11 pr-14 text-right"
        />
        <span className="pointer-events-none absolute top-1/2 right-fib-2 -translate-y-1/2 text-sm text-muted-foreground">
          {formatUnit(unit)}
        </span>
      </div>
    </div>
  );

  return (
    <li className="flex flex-col gap-fib-2 rounded-lg border p-fib-2">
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
      <div className={cn("grid gap-fib-2", central ? "grid-cols-1" : "grid-cols-2")}>
        {field({
          id: `min-stock-${warehouse.id}`,
          name: `minStock-${warehouse.id}`,
          label: `Stok minimum di ${warehouse.name}`,
          value: minStock,
          invalid: parsedMin.kind === "invalid",
          onChange: setMinStock,
        })}
        {central
          ? null
          : field({
              id: `target-stock-${warehouse.id}`,
              name: `targetStock-${warehouse.id}`,
              label: `Target stok di ${warehouse.name}`,
              value: target,
              placeholder: "–",
              invalid: targetError !== null,
              onChange: setTarget,
            })}
      </div>
      {suggestion ? (
        <div className="flex flex-wrap items-center justify-between gap-fib-1 rounded-lg bg-surface px-fib-2 py-fib-1 text-xs text-muted-foreground">
          <span>
            Saran dari pemakaian {SUGGEST_WINDOW_DAYS} hari (±
            {formatQuantity(Number(suggestion.averageDaily), formatUnit(unit))}/hari): minimum{" "}
            {formatQuantity(Number(suggestion.minStock), formatUnit(unit))}, target{" "}
            {formatQuantity(Number(suggestion.targetStock), formatUnit(unit))}
          </span>
          <button
            type="button"
            className="font-medium text-primary"
            onClick={() => {
              setChecked(true);
              setMinStock(suggestion.minStock.replace(".", ","));
              setTarget(suggestion.targetStock.replace(".", ","));
            }}
          >
            Pakai saran
          </button>
        </div>
      ) : null}
      {checked && parsedMin.kind === "invalid" ? (
        <span className="text-xs text-destructive">{parsedMin.message}</span>
      ) : checked && targetError ? (
        <span className="text-xs text-destructive">{targetError}</span>
      ) : null}
    </li>
  );
}
