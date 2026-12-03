import { Box, Flame, Package, SprayCan, Wheat, type LucideIcon } from "lucide-react";

const categoryIcon: Record<string, LucideIcon> = {
  Bahan: Wheat,
  Kemasan: Package,
  Kebersihan: SprayCan,
  Operasional: Flame,
};

// Kotak ikon di depan nama barang, mengikuti kategorinya.
export function ItemIcon({ category }: { category: string }) {
  const Icon = categoryIcon[category] ?? Box;
  return (
    <span
      className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-latte text-latte-foreground"
      aria-hidden
    >
      <Icon className="size-5" />
    </span>
  );
}
