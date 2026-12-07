import {
  Box,
  CupSoda,
  Egg,
  Milk,
  Package,
  Paperclip,
  Soup,
  SprayCan,
  Wheat,
  type LucideIcon,
} from "lucide-react";

// Delapan kategori hasil riset gudang FNB; kategori lain (dibuat Super Admin) memakai ikon kotak.
const categoryIcon: Record<string, LucideIcon> = {
  "Bahan Baku Segar": Egg,
  "Bahan Kering": Wheat,
  "Bumbu dan Penyedap": Soup,
  "Bahan Olahan": Milk,
  "Bahan Minuman": CupSoda,
  Kemasan: Package,
  "Barang Habis Pakai": SprayCan,
  Perlengkapan: Paperclip,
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
