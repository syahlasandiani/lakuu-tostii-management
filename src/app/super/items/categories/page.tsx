import { Suspense } from "react";
import type { Metadata } from "next";

import { CategoriesView } from "@/features/master/components/categories-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Kategori" };

async function Categories() {
  await requirePageUser("super_admin");
  const categories = await db.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, _count: { select: { items: true } } },
  });
  return (
    <CategoriesView
      categories={categories.map((category) => ({
        id: category.id,
        name: category.name,
        itemCount: category._count.items,
      }))}
    />
  );
}

export default function CategoriesPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <Categories />
    </Suspense>
  );
}
