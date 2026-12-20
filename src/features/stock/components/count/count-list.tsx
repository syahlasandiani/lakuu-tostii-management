"use client";

import { useState } from "react";
import { ChevronDown, Search } from "lucide-react";

import { Select } from "@/components/shared/select";
import { SwitchField } from "@/components/shared/switch-field";
import { Input } from "@/components/ui/input";
import { countGrid } from "@/features/stock/components/count/count-row";
import type { CountItem } from "@/features/stock/types";
import { cn } from "@/lib/utils";

export type CountGroup = { name: string; items: CountItem[] };

// Barang yang tampil menurut pencarian dan kategori, dikelompokkan per kategori.
export function groupCountItems(
  items: CountItem[],
  {
    query,
    category,
    hide,
  }: { query: string; category: string; hide: (item: CountItem) => boolean },
): CountGroup[] {
  const keyword = query.trim().toLowerCase();
  const visible = items.filter(
    (item) =>
      (category === "all" || item.category === category) &&
      !hide(item) &&
      (keyword === "" ||
        item.name.toLowerCase().includes(keyword) ||
        item.code.toLowerCase().includes(keyword)),
  );
  return [...new Set(items.map((item) => item.category))]
    .map((name) => ({ name, items: visible.filter((item) => item.category === name) }))
    .filter((group) => group.items.length > 0);
}

// Bilah atas daftar rekap stok, sama untuk karyawan dan Super Admin: dropdown filter kategori di kiri,
// sakelar sembunyikan yang sudah diisi, dan pencarian di kanan.
export function CountToolbar({
  query,
  onQueryChange,
  categories,
  category,
  onCategoryChange,
  toggle,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  categories: string[];
  category: string;
  onCategoryChange: (category: string) => void;
  toggle: { label: string; checked: boolean; onChange: (checked: boolean) => void };
}) {
  return (
    <div className="flex flex-col gap-fib-2">
      <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center">
          <Select
            aria-label="Filter kategori"
            value={category}
            onChange={(event) => onCategoryChange(event.target.value)}
            wrapperClassName="w-full sm:w-52"
          >
            <option value="all">Semua kategori</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          <SwitchField {...toggle} className="w-fit" />
        </div>
        <div className="relative min-w-0 shrink-0 sm:w-80">
          <Input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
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
    </div>
  );
}

// Daftar barang per kategori dengan judul kolom (laptop) dan kelompok yang bisa dibuka-tutup.
export function CountGroups({
  groups,
  isFilled,
  renderRow,
  lastColumn = "Terpakai",
  filledLabel = (filled, total) => `${filled} dari ${total} diisi`,
  collapsed: controlledCollapsed,
  onCollapsedChange,
}: {
  groups: CountGroup[];
  isFilled: (item: CountItem) => boolean;
  renderRow: (item: CountItem) => React.ReactNode;
  // Judul kolom terakhir: "Terpakai" untuk outlet, "Selisih" untuk opname Pusat.
  lastColumn?: string;
  // Keterangan di samping nama kategori; null bila tidak perlu ditampilkan.
  filledLabel?: (filled: number, total: number) => string | null;
  // Kelompok yang ditutup, bila form perlu membukanya sendiri (misalnya untuk melompat ke isian salah).
  collapsed?: Set<string>;
  onCollapsedChange?: (collapsed: Set<string>) => void;
}) {
  const [ownCollapsed, setOwnCollapsed] = useState<Set<string>>(new Set());
  const collapsed = controlledCollapsed ?? ownCollapsed;

  function toggleGroup(name: string) {
    const next = new Set(collapsed);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    if (onCollapsedChange) onCollapsedChange(next);
    else setOwnCollapsed(next);
  }

  return (
    <div className="flex flex-col gap-fib-2">
      {/* Judul kolom, hanya di laptop */}
      <div
        className={cn(
          "hidden h-[3.4375rem] rounded-lg bg-latte text-xs font-semibold text-latte-foreground",
          countGrid,
        )}
        aria-hidden
      >
        <span>Barang</span>
        {/* Judul kolom angka rata kanan, sejajar dengan angkanya (aturan tabel 18 Desember 2026). */}
        <span className="text-right">Tercatat</span>
        <span className="text-right">Sisa di gudang</span>
        <span className="text-right">{lastColumn}</span>
      </div>

      {groups.map((group) => {
        const open = !collapsed.has(group.name);
        const label = filledLabel(group.items.filter(isFilled).length, group.items.length);
        return (
          <section key={group.name} aria-label={group.name}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => toggleGroup(group.name)}
              className="flex h-11 w-full items-center gap-fib-1 border-b text-left md:px-fib-2"
            >
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  !open && "-rotate-90",
                )}
                aria-hidden
              />
              <span className="font-semibold">{group.name}</span>
              {label ? <span className="text-xs text-muted-foreground">{label}</span> : null}
            </button>
            {open ? <ul className="flex flex-col">{group.items.map(renderRow)}</ul> : null}
          </section>
        );
      })}
    </div>
  );
}
