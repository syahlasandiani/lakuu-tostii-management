import { SegmentedNav } from "@/components/shared/segmented-nav";

type DayTabsProps = {
  days: { date: string; status: string }[];
  active: string;
  today: string;
  // Halaman yang sedang dibuka, misalnya "/outlet/counts".
  basePath: string;
  label: string;
};

// Pilihan "Hari ini" atau "Kemarin" untuk isian harian admin outlet, beserta statusnya. Bentuknya
// kontrol segmen yang sama dengan pilihan lokasi dan tampilan di halaman lain (keputusan
// 20 Desember 2026); statusnya ("Belum dikirim", "Lewat batas") tertulis kecil di samping label.
export function DayTabs({ days, active, today, basePath, label }: DayTabsProps) {
  return (
    <SegmentedNav
      label={label}
      active={active}
      className="self-start"
      items={days.map((day) => ({
        key: day.date,
        label: day.date === today ? "Hari ini" : "Kemarin",
        href: day.date === today ? basePath : `${basePath}?date=${day.date}`,
        note: day.status,
      }))}
    />
  );
}
