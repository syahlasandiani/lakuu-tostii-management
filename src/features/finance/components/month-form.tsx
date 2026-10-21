import { MonthSelect } from "@/components/shared/month-select";
import { NativeSelect } from "@/components/shared/native-select";

type OutletFilter = {
  options: { id: number; name: string }[];
  // id outlet terpilih; kosong berarti semua outlet (bila diizinkan).
  value: string;
  allowAll?: boolean;
};

// Baris filter laporan (form GET): outlet (opsional) dan bulan, lalu Terapkan.
// Bentuknya sama di semua tab Laporan Keuangan.
export function MonthForm({
  action,
  month,
  outlet,
}: {
  action: string;
  month: string;
  outlet?: OutletFilter;
}) {
  return (
    <form
      className="flex flex-wrap items-end gap-fib-1"
      action={action}
      aria-label="Filter laporan"
    >
      {outlet ? (
        <NativeSelect
          name="warehouse"
          aria-label="Outlet"
          defaultValue={outlet.value}
          wrapperClassName="w-full sm:w-52"
        >
          {outlet.allowAll ? <option value="">Semua Outlet</option> : null}
          {outlet.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </NativeSelect>
      ) : null}
      <MonthSelect value={month} className="w-[calc(100%-7rem)] sm:w-44" />
      <button
        type="submit"
        className="h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
      >
        Terapkan
      </button>
    </form>
  );
}
