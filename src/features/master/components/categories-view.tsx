"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { CardCount } from "@/components/shared/card-count";
import { SectionCard } from "@/components/shared/section-card";
import {
  bodyCell,
  headCell,
  headRow,
  numberCell,
  rowAction,
} from "@/components/shared/table-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createCategoryAction, renameCategoryAction } from "@/features/master/actions";
import { cn } from "@/lib/utils";

type Category = { id: number; name: string; itemCount: number };

// Tab Kategori (spesifikasi 5.3): daftar, tambah, dan ubah nama. Tidak ada hapus kategori.
export function CategoriesView({ categories }: { categories: Category[] }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  return (
    <>
      <PageHeader title="Data Master">
        <Button className="h-11 px-fib-2" onClick={() => setCreating(true)}>
          <Plus aria-hidden />
          Tambah kategori
        </Button>
      </PageHeader>
      <SectionTabs section="master" />

      <SectionCard
        title="Kategori barang"
        action={<CardCount items={[{ value: categories.length, label: "kategori" }]} />}
      >
        {categories.length === 0 ? (
          <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
            Belum ada kategori.
          </p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className={headRow}>
                <th scope="col" className={headCell}>
                  Kategori
                </th>
                <th scope="col" className={cn(headCell, "text-right")}>
                  Jumlah barang
                </th>
                <th scope="col" className={cn(headCell, "w-px text-right")}>
                  <span className="sr-only">Tindakan</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id} className="border-b last:border-0">
                  <th scope="row" className={cn(bodyCell, "text-left font-medium")}>
                    {category.name}
                  </th>
                  <td className={cn(bodyCell, numberCell)}>{category.itemCount}</td>
                  <td className={cn(bodyCell, "text-right")}>
                    {/* Tautan teks seperti tindakan baris lain. */}
                    <button
                      type="button"
                      className={rowAction}
                      aria-label={`Ubah nama ${category.name}`}
                      onClick={() => setEditing(category)}
                    >
                      <Pencil aria-hidden />
                      Ubah
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>

      <FormDialog
        open={creating}
        onOpenChange={setCreating}
        title="Tambah kategori"
        action={createCategoryAction}
        submitLabel="Simpan kategori"
        successMessage="Kategori ditambahkan."
      >
        <Field label="Nama kategori" htmlFor="category-name">
          <Input
            id="category-name"
            name="name"
            maxLength={60}
            required
            autoComplete="off"
            className="h-11"
          />
        </Field>
      </FormDialog>
      <FormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing ? `Ubah nama ${editing.name}` : "Ubah nama kategori"}
        action={renameCategoryAction}
        submitLabel="Simpan"
        successMessage="Nama kategori disimpan."
      >
        {editing ? (
          <>
            <input type="hidden" name="categoryId" value={editing.id} />
            <Field label="Nama kategori" htmlFor="category-rename">
              <Input
                id="category-rename"
                name="name"
                defaultValue={editing.name}
                maxLength={60}
                required
                autoComplete="off"
                className="h-11"
              />
            </Field>
          </>
        ) : null}
      </FormDialog>
    </>
  );
}
