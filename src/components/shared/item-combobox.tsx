"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

import { cn } from "@/lib/utils";

export type ComboboxOption = {
  value: string;
  label: string;
  // Teks kecil di kanan, misalnya satuan atau stok tersedia.
  hint?: string;
  // Kata tambahan untuk pencarian, misalnya kode barang.
  keywords?: string;
};

type ItemComboboxProps = {
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder: string;
  "aria-label": string;
  disabled?: boolean;
  id?: string;
  // Galat dari form: kolom diberi bingkai merah dan dikaitkan ke pesannya.
  invalid?: boolean;
  "aria-describedby"?: string;
};

// Pemilih barang yang bisa dicari dengan mengetik (nama atau kode), pengganti daftar pilihan
// panjang. Bisa dipakai dengan papan ketik: panah atas/bawah, Enter, dan Esc. Daftar terbuka saat
// kolom diklik, diketik, atau ditekan panah bawah; tidak saat fokus dipindah form ke kolom yang
// salah, supaya pesan galat di bawahnya tidak tertutup.
export function ItemCombobox({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  id,
  invalid,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
}: ItemComboboxProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const selected = options.find((option) => option.value === value) ?? null;

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return options;
    return options.filter((option) =>
      `${option.label} ${option.keywords ?? ""}`.toLowerCase().includes(keyword),
    );
  }, [options, query]);

  function choose(option: ComboboxOption) {
    onChange(option.value);
    setOpen(false);
    setQuery("");
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.min(current + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter" && open && filtered[highlight]) {
      event.preventDefault();
      choose(filtered[highlight]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div className="relative min-w-0">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          disabled={disabled}
          placeholder={selected ? selected.label : placeholder}
          value={open ? query : (selected?.label ?? "")}
          onFocus={() => setHighlight(0)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            // Memberi waktu klik pada pilihan sebelum daftar ditutup.
            setTimeout(() => {
              setOpen(false);
              setQuery("");
            }, 120);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlight(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className={cn(
            "h-11 w-full truncate rounded-lg border border-input bg-card pr-10 pl-10 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
            selected && !open && "placeholder:text-foreground",
          )}
        />
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </div>
      {open && !disabled ? (
        <ul
          id={listId}
          role="listbox"
          // Daftar yang bisa digulir ikut kebagian Tab di Chrome, lalu hilang saat ditutup dan
          // fokus jatuh ke <body>. Tab dari kolom ini harus langsung ke isian berikutnya.
          tabIndex={-1}
          className="absolute z-40 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border bg-popover p-1 shadow-lg"
        >
          {filtered.length === 0 ? (
            <li className="px-fib-2 py-fib-1 text-sm text-muted-foreground">
              Tidak ada barang yang cocok.
            </li>
          ) : (
            filtered.map((option, index) => (
              <li
                key={option.value}
                role="option"
                aria-selected={option.value === value}
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(option);
                }}
                onMouseEnter={() => setHighlight(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-fib-1 rounded-md px-fib-2 py-fib-1 text-sm",
                  index === highlight && "bg-surface",
                )}
              >
                <Check
                  className={cn(
                    "size-4 shrink-0 text-primary",
                    option.value === value ? "opacity-100" : "opacity-0",
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint ? (
                  <span className="shrink-0 text-xs text-muted-foreground">{option.hint}</span>
                ) : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
