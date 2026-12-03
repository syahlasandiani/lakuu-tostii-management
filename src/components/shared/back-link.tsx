import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// Tautan kembali di atas judul halaman rincian dan formulir. Satu gaya untuk semua halaman:
// abu tenang supaya tidak bersaing dengan judul, menggelap saat disentuh.
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-my-1 inline-flex w-fit items-center gap-1.5 self-start rounded-md py-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}
