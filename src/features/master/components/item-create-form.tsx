"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { actionBarClass } from "@/components/shared/action-bar";
import { ButtonStatus } from "@/components/shared/button-status";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { FieldErrorsProvider, useRequiredFields } from "@/components/shared/required-fields";
import { PriceInput } from "@/components/shared/price-input";
import { SectionCard } from "@/components/shared/section-card";
import { Select } from "@/components/shared/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createItemAction } from "@/features/master/actions";
import { ExpirySwitch } from "@/features/master/components/expiry-switch";
import { ITEM_UNITS } from "@/features/master/units";
import { EXPIRY_REQUIRED_CATEGORIES } from "@/lib/expiry";
import { formatUnit } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/server/errors";

type Option = { id: number; name: string };

// Halaman Tambah barang (spesifikasi 3.3), dulu jendela pop-up. Tiga kelompok seperti form lain:
// data barang, gudang tempat barang dipakai, dan harga awal. Simpan ada di bilah bawah.
export function ItemCreateForm({
  categories,
  warehouses,
  today,
}: {
  categories: Option[];
  warehouses: Option[];
  today: string;
}) {
  const router = useRouter();
  // Barang baru langsung terdaftar di semua gudang; bisa dimatikan per gudang.
  const [selected, setSelected] = useState(() => new Set(warehouses.map((item) => item.id)));
  // Wajib tanggal kedaluwarsa: ikut kategori (barang mudah basi) sampai sakelarnya diubah sendiri.
  const [requiresExpiry, setRequiresExpiry] = useState(false);
  const [expiryTouched, setExpiryTouched] = useState(false);
  const [state, formAction, pending] = useActionState<
    ActionResult<{ itemId: number }> | null,
    FormData
  >(async (previous, form) => {
    const result = await createItemAction(previous as never, form);
    if (result.ok) {
      toast.success("Barang ditambahkan.");
      router.push(`/super/items/${result.data.itemId}`);
    } else {
      toast.error(result.message);
    }
    return result;
  }, null);

  const required = useRequiredFields();

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <form action={formAction} className="contents" {...required.formProps}>
      <FieldErrorsProvider errors={required.errors}>
        <SectionCard title="Data barang">
          <div className="grid gap-fib-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Field label="Kode" htmlFor="item-code">
              <Input
                id="item-code"
                name="code"
                required
                autoComplete="off"
                className="h-11 uppercase"
              />
            </Field>
            <Field label="Nama barang" htmlFor="item-name">
              <Input id="item-name" name="name" required autoComplete="off" className="h-11" />
            </Field>
          </div>
          <div className="grid gap-fib-2 sm:grid-cols-2">
            <Field label="Kategori" htmlFor="item-category">
              <Select
                id="item-category"
                name="categoryId"
                defaultValue=""
                required
                onChange={(event) => {
                  if (expiryTouched) return;
                  const name = categories.find(
                    (item) => String(item.id) === event.target.value,
                  )?.name;
                  setRequiresExpiry(name ? EXPIRY_REQUIRED_CATEGORIES.includes(name) : false);
                }}
              >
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
            <Field label="Satuan" htmlFor="item-unit">
              <Select id="item-unit" name="unit" defaultValue="" required>
                <option value="" disabled>
                  Pilih satuan
                </option>
                {ITEM_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {formatUnit(unit)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <ExpirySwitch
            checked={requiresExpiry}
            onChange={(checked) => {
              setExpiryTouched(true);
              setRequiresExpiry(checked);
            }}
          />
        </SectionCard>

        <SectionCard
          title="Gudang"
          action={
            <p className="text-sm text-muted-foreground">
              {selected.size} dari {warehouses.length} gudang
            </p>
          }
        >
          {/* Daftar bersekat ala iOS: nama gudang di kiri, sakelar di kanan. */}
          <ul className="flex flex-col divide-y rounded-lg border">
            {warehouses.map((warehouse) => {
              const on = selected.has(warehouse.id);
              return (
                <li key={warehouse.id}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    onClick={() => toggle(warehouse.id)}
                    className="flex min-h-12 w-full items-center justify-between gap-fib-2 px-fib-2 text-left text-sm font-medium transition-colors outline-none hover:bg-surface/60 focus-visible:bg-surface focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    {warehouse.name}
                    <span
                      className={cn(
                        "flex h-[1.875rem] w-[3.1875rem] shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ease-out",
                        on ? "bg-primary" : "bg-black/[0.12]",
                      )}
                      aria-hidden
                    >
                      <span
                        className={cn(
                          "size-[1.625rem] rounded-full bg-card shadow-[0_3px_8px_rgb(0_0_0/0.15),0_1px_1px_rgb(0_0_0/0.06)] transition-transform duration-200 ease-out",
                          on && "translate-x-[1.3125rem]",
                        )}
                      />
                    </span>
                  </button>
                  {on ? <input type="hidden" name="warehouse" value={warehouse.id} /> : null}
                </li>
              );
            })}
          </ul>
        </SectionCard>

        <SectionCard title="Harga awal">
          <div className="grid gap-fib-2 sm:grid-cols-2">
            <Field label="Harga per satuan" htmlFor="item-price" hint="Opsional">
              <PriceInput id="item-price" name="pricePerUnit" />
            </Field>
            <Field
              label="Berlaku mulai"
              htmlFor="item-price-date"
              requiredMessage="Isi tanggal mulai berlaku."
            >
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
        </SectionCard>

        <div className={cn(actionBarClass, "flex flex-col gap-fib-2")}>
          <FormError message={state && !state.ok ? state.message : null} />
          <div className="flex items-center justify-end gap-fib-1">
            <Button asChild variant="outline" className="h-11 px-fib-3">
              <Link href="/super/items">Batal</Link>
            </Button>
            <Button type="submit" className="h-11 px-fib-3" disabled={pending}>
              <ButtonStatus pending={pending}>Simpan barang</ButtonStatus>
            </Button>
          </div>
        </div>
      </FieldErrorsProvider>
    </form>
  );
}
