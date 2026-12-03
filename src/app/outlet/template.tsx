// Pindah antar-menu utama: isi halaman muncul dengan fade 150 ms (hanya opacity, tanpa geser).
// Template di-remount per menu utama, jadi pindah tab di dalam satu menu tetap instan.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 animate-page flex-col gap-fib-3">{children}</div>;
}
