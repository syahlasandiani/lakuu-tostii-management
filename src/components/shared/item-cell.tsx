import { ItemIcon } from "@/components/shared/item-icon";

// Sel barang yang sama di semua daftar barang (keputusan 20 Desember 2026): ikon kategori, nama,
// lalu "kode · kategori" di bawahnya. Kategori tidak punya kolom sendiri. Daftar yang sudah
// dikelompokkan per kategori (Rekap Stok, Opname) memberi category kosong supaya tidak dobel.
export function ItemCell({
  name,
  code,
  category,
  showCategory = true,
  badge,
}: {
  // Nama barang; boleh berupa tautan.
  name: React.ReactNode;
  code: string;
  category: string;
  showCategory?: boolean;
  // Penanda kecil di samping nama, misalnya "Nonaktif".
  badge?: React.ReactNode;
}) {
  return (
    <span className="flex items-center gap-fib-2">
      <ItemIcon category={category} />
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-fib-1">
          <span className="block truncate font-medium">{name}</span>
          {badge}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {showCategory && category ? `${code} · ${category}` : code}
        </span>
      </span>
    </span>
  );
}
