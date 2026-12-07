"use client";

import { Children, isValidElement, useEffect, useRef, useState } from "react";
import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

type SelectProps = {
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  // Bentuknya sama dengan onChange <select>, supaya pemakaian lama tidak perlu diubah.
  onChange?: (event: { target: { value: string } }) => void;
  disabled?: boolean;
  required?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  className?: string;
  // Kelas untuk pembungkus, misalnya lebar.
  wrapperClassName?: string;
  // Daftar <option value="…">Teks</option>, sama seperti <select>.
  children: React.ReactNode;
};

type Option = { value: string; label: string; disabled: boolean };

// Radix tidak menerima nilai kosong, padahal "" dipakai untuk "Semua …" dan "Pilih …".
const EMPTY = "__kosong__";
const toItem = (value: string) => (value === "" ? EMPTY : value);
const fromItem = (value: string) => (value === EMPTY ? "" : value);

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

// Mengambil <option> dari children, termasuk yang dibungkus fragmen atau dibuat dengan map.
function readOptions(children: React.ReactNode): Option[] {
  return Children.toArray(children).flatMap((child): Option[] => {
    if (
      !isValidElement<{ value?: string | number; disabled?: boolean; children?: React.ReactNode }>(
        child,
      )
    )
      return [];
    if (child.type !== "option") return readOptions(child.props.children);
    const label = textOf(child.props.children);
    return [
      {
        value: String(child.props.value ?? label),
        label,
        disabled: Boolean(child.props.disabled),
      },
    ];
  });
}

// Pilihan dengan daftar buatan sendiri (bukan daftar bawaan sistem operasi), supaya huruf, ukuran,
// dan warnanya sama dengan bagian lain aplikasi. <select> tersembunyi tetap ada untuk formulir:
// nilainya ikut terkirim dan saringan yang langsung berlaku tetap menerima peristiwa change.
export function Select({
  id,
  name,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  "aria-label": ariaLabel,
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
  className,
  wrapperClassName,
  children,
}: SelectProps) {
  const options = readOptions(children);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(String(defaultValue ?? options[0]?.value ?? ""));
  const current = controlled ? String(value) : inner;
  const nativeRef = useRef<HTMLSelectElement>(null);
  const changed = useRef(false);

  // Setelah nilai <select> tersembunyi diperbarui React, kabarkan ke formulir di atasnya.
  useEffect(() => {
    if (!changed.current) return;
    changed.current = false;
    nativeRef.current?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [current]);

  return (
    <div className={cn("relative", wrapperClassName)}>
      <SelectPrimitive.Root
        value={toItem(current)}
        disabled={disabled}
        onValueChange={(next) => {
          const real = fromItem(next);
          changed.current = true;
          if (!controlled) setInner(real);
          onChange?.({ target: { value: real } });
        }}
      >
        <SelectPrimitive.Trigger
          id={id}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "flex h-11 w-full items-center justify-between gap-fib-1 rounded-lg border border-input bg-card px-fib-2 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[state=open]:border-ring",
            className,
          )}
        >
          <span className="min-w-0 truncate">
            <SelectPrimitive.Value />
          </span>
          <SelectPrimitive.Icon asChild>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg origin-(--radix-select-content-transform-origin) duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            <SelectPrimitive.Viewport className="max-h-72 p-1">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={toItem(option.value)}
                  disabled={option.disabled}
                  className="relative flex cursor-pointer items-center gap-fib-1 rounded-md py-fib-1 pr-fib-2 pl-8 text-sm outline-none select-none data-disabled:cursor-default data-disabled:text-muted-foreground data-highlighted:bg-surface"
                >
                  <SelectPrimitive.ItemIndicator className="absolute left-fib-1 flex items-center">
                    <Check className="size-4 text-primary" aria-hidden />
                  </SelectPrimitive.ItemIndicator>
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>

      {/* Untuk formulir saja; tidak terlihat dan tidak bisa dipilih dengan papan ketik. */}
      <select
        ref={nativeRef}
        name={name}
        value={current}
        onChange={() => {}}
        disabled={disabled}
        required={required}
        aria-hidden
        tabIndex={-1}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
