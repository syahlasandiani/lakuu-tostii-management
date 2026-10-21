import { NativeSelect } from "@/components/shared/native-select";
import { todayKey } from "@/server/time";

const monthName = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

// Bulan dalam bahasa Indonesia ("Oktober 2026"), 24 bulan terakhir sampai bulan yang dipilih atau
// bulan ini (WIB). Pengganti <input type="month"> yang mengikuti bahasa browser.
// Hanya untuk komponen server.
export function MonthSelect({
  value,
  name = "month",
  current,
  label = "Bulan",
  className,
}: {
  value: string;
  name?: string;
  // Bulan terakhir di daftar (biasanya bulan ini).
  current?: string;
  label?: string;
  className?: string;
}) {
  const thisMonth = current ?? todayKey().slice(0, 7);
  const last = value > thisMonth ? value : thisMonth;
  const [year, month] = last.split("-").map(Number);
  const options = Array.from({ length: 24 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - index, 1));
    return { value: date.toISOString().slice(0, 7), label: monthName.format(date) };
  });
  return (
    <NativeSelect
      name={name}
      aria-label={label}
      defaultValue={value}
      wrapperClassName={className ?? "w-44"}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label.charAt(0).toUpperCase() + option.label.slice(1)}
        </option>
      ))}
    </NativeSelect>
  );
}
