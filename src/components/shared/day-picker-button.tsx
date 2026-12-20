"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

// Tanggal di tengah pemilih hari: diklik membuka kalender bawaan browser untuk lompat ke tanggal
// mana pun (tanpa harus menekan panah hari demi hari). Perpindahan lewat tautan biasa, supaya
// peringatan "belum disimpan" (LeaveGuard) tetap menahannya bila ada isian yang belum disimpan.
export function DayPickerButton({
  action,
  date,
  max,
  label,
  hidden,
}: {
  action: string;
  date: string;
  max: string;
  label: string;
  hidden?: Record<string, string>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const [target, setTarget] = useState<string | null>(null);

  function go(value: string) {
    if (!value || value > max || value === date) return;
    flushSync(() => setTarget(`${action}?${new URLSearchParams({ ...hidden, date: value })}`));
    link.current?.click();
  }

  return (
    <div className="relative self-stretch border-x">
      <button
        type="button"
        aria-label={`Pilih tanggal (${label})`}
        onClick={() => input.current?.showPicker()}
        className="inline-flex h-full w-72 items-center whitespace-nowrap justify-center gap-fib-1 px-fib-3 text-sm font-medium transition-colors outline-none hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
        {label}
      </button>
      {/* Kolom tanggal tidak terlihat; hanya kalendernya yang dipakai, muncul di bawah tombol. */}
      <input
        ref={input}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={date}
        max={max}
        onChange={(event) => go(event.target.value)}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
      />
      {target ? <Link ref={link} href={target} hidden tabIndex={-1} aria-hidden /> : null}
    </div>
  );
}
