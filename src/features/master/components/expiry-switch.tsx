"use client";

import { SwitchField } from "@/components/shared/switch-field";

// Sakelar "Wajib tanggal kedaluwarsa" di form barang. Nilainya dikirim lewat input tersembunyi
// "requiresExpiry" ("true"/"false").
export function ExpirySwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <SwitchField
        label="Wajib tanggal kedaluwarsa"
        checked={checked}
        onChange={onChange}
        className="w-full"
      />
      <p className="text-xs text-muted-foreground">
        Untuk barang mudah basi: tanggal kedaluwarsa harus diisi saat pembelian.
      </p>
      <input type="hidden" name="requiresExpiry" value={checked ? "true" : "false"} />
    </div>
  );
}
