import { cn } from "@/lib/utils";

// Kartu putih di atas latar abu, dipakai juga oleh komponen yang butuh bentuk kartu sendiri.
export const cardClass = "rounded-xl bg-card shadow-sm ring-1 ring-black/5";

type SectionCardProps = {
  title?: string;
  // Elemen di sisi kanan judul, misalnya tombol atau filter.
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

export function SectionCard({ title, action, className, children }: SectionCardProps) {
  return (
    <section className={cn(cardClass, "flex flex-col gap-fib-3 p-fib-2 sm:p-fib-3", className)}>
      {title || action ? (
        <div className="flex flex-wrap items-center justify-between gap-fib-1">
          {title ? <h2 className="text-lg">{title}</h2> : null}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
