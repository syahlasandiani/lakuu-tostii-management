import { AppShell } from "@/components/layout/app-shell";

// Wilayah Super Admin (Fasya dan Ninuk). Peran diperiksa di AppShell dan di setiap halaman.
export default function SuperLayout({ children }: LayoutProps<"/super">) {
  return <AppShell role="super_admin">{children}</AppShell>;
}
