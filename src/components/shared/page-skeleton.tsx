// Kerangka saat halaman memuat: bentuknya mengikuti tata letak umum (filter, lalu kartu isi).
export function PageSkeleton({ variant = "table" }: { variant?: "table" | "card" }) {
  return (
    <div className="flex animate-pulse flex-col gap-fib-3" aria-hidden>
      {variant === "table" ? <div className="h-11 w-full max-w-md rounded-lg bg-black/5" /> : null}
      <div className="flex flex-col gap-fib-2 rounded-xl bg-black/[0.03] p-fib-3">
        <div className="h-5 w-40 rounded bg-black/5" />
        {[1, 2, 3, 4, 5].map((key) => (
          <div key={key} className="h-10 rounded-lg bg-black/5" />
        ))}
      </div>
    </div>
  );
}
