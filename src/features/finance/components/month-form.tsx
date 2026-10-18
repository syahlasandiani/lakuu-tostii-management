// Pemilih bulan sederhana (form GET), dengan parameter lain yang ikut dibawa.
export function MonthForm({
  action,
  month,
  hidden,
}: {
  action: string;
  month: string;
  hidden?: Record<string, string>;
}) {
  return (
    <form className="flex items-end gap-fib-1" action={action}>
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input
        type="month"
        name="month"
        aria-label="Bulan"
        defaultValue={month}
        className="h-11 rounded-lg border border-input bg-card px-fib-2 text-sm shadow-xs"
      />
      <button
        type="submit"
        className="h-11 rounded-lg border bg-card px-fib-2 text-sm font-medium shadow-xs transition-colors hover:bg-surface"
      >
        Tampilkan
      </button>
    </form>
  );
}
