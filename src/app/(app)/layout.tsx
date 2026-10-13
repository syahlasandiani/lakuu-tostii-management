import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";

// Kerangka semua halaman setelah login: latar abu muda dengan kartu putih di atasnya.
// Laptop: sidebar di kiri. HP: header di atas, navigasi di bawah.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh bg-canvas">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="stagger flex flex-1 flex-col gap-fib-3 px-fib-2 pt-fib-3 pb-28 sm:px-fib-3 lg:px-fib-4 lg:py-fib-4">
          {children}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
