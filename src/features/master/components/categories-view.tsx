"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createCategoryAction, renameCategoryAction } from "@/features/master/actions";

type Category = { id: number; name: string; itemCount: number };

// Tab Kategori (spesifikasi 5.3): daftar, tambah, dan ubah nama. Tidak ada hapus kategori.
export function CategoriesView({ categories }: { categories: Category[] }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  return (
    <>
      <PageHeader title="Kategori" description="Pengelompokan barang, misalnya Bahan dan Kemasan.">
        <Button className="h-11 px-fib-2" onClick={() => setCreating(true)}>
          <Plus aria-hidden />
          Tambah kategori
        </Button>
      </PageHeader>

      <SectionCard>
        {categories.length === 0 ? (
          <p className="rounded-lg border border-dashed p-fib-2 text-sm text-muted-foreground">
            Belum ada kategori. Tambahkan kategori sebelum menambah barang.
          </p>
        ) : (
          <ul className="flex flex-col">
            {categories.map((category) => (
              <li
                key={category.id}
                className="flex items-center justify-between gap-fib-2 border-b py-fib-1 last:border-0"
              >
                <span className="flex flex-col leading-tight">
                  <span className="font-medium">{category.name}</span>
                  <span className="text-xs text-muted-foreground">{category.itemCount} barang</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Ubah nama ${category.name}`}
                  onClick={() => setEditing(category)}
                >
                  <Pencil aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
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
