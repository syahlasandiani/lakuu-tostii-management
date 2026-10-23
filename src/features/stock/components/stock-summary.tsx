import { cardClass } from "@/components/shared/section-card";
import type { StockRow } from "@/features/stock/types";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

// Ringkasan satu lokasi (spesifikasi 5.3): barang terdaftar, stok rendah atau habis, dan nilai stok.
// Tiga angka dalam satu kartu bersekat, bukan tiga kartu terpisah.
export function StockSummary({
  rows,
  showValue,
  opened,
}: {
  rows: StockRow[];
  showValue: boolean;
  // Gudang sudah punya stok awal. Sebelum itu status stok belum bermakna.
  opened: boolean;
}) {
  const totalValue = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  const unpriced = rows.filter((row) => row.value === null).length;
  const low = rows.filter((row) => row.status === "low_stock").length;
  const out = rows.filter((row) => row.status === "out_of_stock").length;

  const stats = [
    { label: "Barang terdaftar", value: `${rows.length}`, note: "Aktif di lokasi ini" },
    {
      label: "Stok rendah atau habis",
      value: opened ? `${low + out}` : "–",
      note: opened ? `${low} stok rendah, ${out} habis` : "Menunggu stok awal",
      warning: opened && low + out > 0,
    },
    ...(showValue
      ? [
          {
            label: "Nilai stok",
            value: formatRupiah(totalValue),
            note:
              unpriced > 0
                ? `${unpriced} barang belum punya harga`
                : "Memakai harga master hari ini",
          },
        ]
      : []),
  ];

  return (
    <section
      aria-label="Ringkasan stok"
      className={cn(cardClass, "grid divide-y sm:divide-x sm:divide-y-0", "sm:grid-cols-3")}
    >
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col gap-1 p-fib-3">
          <p className="text-sm text-muted-foreground">{stat.label}</p>
          <p
            className={cn(
              "text-xl font-semibold tabular-nums",
              "warning" in stat && stat.warning && "text-amber-800",
            )}
          >
            {stat.value}
          </p>
          <p className="text-xs text-muted-foreground">{stat.note}</p>
        </div>
      ))}
    </section>
  );
}
