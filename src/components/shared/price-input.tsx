"use client";

import { useState } from "react";

import { Input } from "@/components/ui/input";
import { parseMoney, rewriteMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type PriceInputProps = {
  id: string;
  name: string;
  required?: boolean;
  className?: string;
};

// Kolom harga per satuan (spesifikasi 3.2): titik untuk ribuan, koma untuk desimal (maks. 2 angka).
// Isian dikirim apa adanya lalu dibaca ulang di server. Saat ditinggalkan, isinya ditulis ulang
// sesuai hasil bacaan ("17000" menjadi "17.000").
export function PriceInput({ id, name, required, className }: PriceInputProps) {
  const [text, setText] = useState("");
  const parsed = parseMoney(text, { allowDecimals: true });
  const message = parsed.kind === "invalid" ? parsed.message : null;

  return (
    <div className="flex flex-col gap-1">
      <div className="relative">
        <span
          className="pointer-events-none absolute top-1/2 left-fib-2 -translate-y-1/2 text-sm text-muted-foreground"
          aria-hidden
        >
          Rp
        </span>
        <Input
          id={id}
          name={name}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          required={required}
          value={text}
          aria-invalid={message !== null}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => setText(rewriteMoney(text, { allowDecimals: true }))}
          className={cn("h-11 pl-11 text-right tabular-nums", className)}
        />
      </div>
      {message ? <p className="text-xs text-destructive">{message}</p> : null}
    </div>
  );
}
