import Link from "next/link";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-fib-2", className)}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
        LT
      </span>
      <span className="flex flex-col leading-tight whitespace-nowrap collapsed:hidden">
        <span className="font-semibold">{siteConfig.name}</span>
        <span className="text-xs text-muted-foreground">{siteConfig.tagline}</span>
      </span>
    </span>
  );
}

export function Brand({ href }: { href: string }) {
  return (
    <Link href={href} aria-label={`${siteConfig.name}, ke Dashboard`} className="min-w-0">
      <BrandLogo />
    </Link>
  );
}
