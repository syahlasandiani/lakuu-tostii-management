import { AppShell } from "@/components/layout/app-shell";

// Wilayah admin outlet. Peran diperiksa di AppShell dan di setiap halaman.
export default function OutletLayout({ children }: LayoutProps<"/outlet">) {
  return <AppShell role="outlet_admin">{children}</AppShell>;
}
