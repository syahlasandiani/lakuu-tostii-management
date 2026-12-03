import Link from "next/link";

import { LogoMark } from "@/components/layout/logo-mark";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

// onSidebar: di atas sidebar marun, logo putih tanpa kotak.
export function BrandLogo({ className, onSidebar }: { className?: string; onSidebar?: boolean }) {
  return (
    <span className={cn("flex items-center gap-fib-2", className)}>
      {onSidebar ? (
        // Biji kopi dibuat lebih kecil (28 px) di dalam kotak 40 px, supaya tetap sejajar dengan ikon menu.
        <span className="flex size-10 shrink-0 items-center justify-center">
          <LogoMark variant="light" color="#ffffff" className="size-7" />
        </span>
      ) : (
        <LogoMark />
      )}
      <span className="flex flex-col leading-tight whitespace-nowrap transition-opacity duration-200 ease-out collapsed:opacity-0">
        <span className="font-semibold">{siteConfig.name}</span>
        <span
          className={cn(
            "text-xs",
            onSidebar ? "text-sidebar-foreground/65" : "text-muted-foreground",
          )}
        >
          {siteConfig.tagline}
        </span>
      </span>
    </span>
  );
}

export function Brand({ href, onSidebar }: { href: string; onSidebar?: boolean }) {
  return (
    <Link
      href={href}
      className="min-w-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/50"
    >
      {/* Nama tautan = teks yang terlihat ditambah tujuannya, supaya pengguna perintah suara bisa
          menyebut apa yang ia lihat (WCAG 2.5.3). */}
      <BrandLogo onSidebar={onSidebar} />
      <span className="sr-only">, ke Dashboard</span>
    </Link>
  );
}
