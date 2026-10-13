import { Search } from "lucide-react";

import { Brand } from "@/components/layout/brand";
import { UserMenu } from "@/components/layout/user-menu";
import { Input } from "@/components/ui/input";
import { NotificationsMenu } from "@/features/notifications/components/notifications-menu";

// Bilah atas. Laptop: pencarian barang dan notifikasi. HP: logo, notifikasi, dan menu pengguna.
export function AppHeader() {
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-fib-2 border-b bg-canvas/95 px-fib-2 backdrop-blur sm:px-fib-3 lg:h-[4.5rem] lg:px-fib-4">
      <div className="lg:hidden">
        <Brand />
      </div>
      {/* Pencarian membuka Kelola Stok dengan kata kunci terisi. */}
      <form action="/stock" role="search" className="relative hidden w-80 lg:block">
        <Input
          type="search"
          name="q"
          placeholder="Cari barang"
          aria-label="Cari barang di stok"
          autoComplete="off"
          className="h-11 pr-10"
        />
        <Search
          className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
      </form>
      <div className="flex items-center gap-fib-1">
        <NotificationsMenu />
        <div className="lg:hidden">
          <UserMenu variant="avatar" />
        </div>
      </div>
    </header>
  );
}
