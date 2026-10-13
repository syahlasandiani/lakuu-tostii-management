import {
  History,
  LayoutDashboard,
  Package,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavChild = {
  title: string;
  href: string;
};

export type NavItem = {
  title: string;
  // Label pendek untuk navigasi bawah di HP.
  shortTitle: string;
  href: string;
  icon: LucideIcon;
  // Sub-menu: tampil di sidebar (laptop) dan sebagai tab di halaman (HP).
  children?: NavChild[];
};

// Empat menu utama untuk semua peran (Bagian 3 aturan proses bisnis).
export const mainNav: NavItem[] = [
  {
    title: "Dashboard",
    shortTitle: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Kelola Stok",
    shortTitle: "Stok",
    href: "/stock",
    icon: Package,
    // Pembelian, pengiriman, dan lainnya ditambahkan di sini.
    children: [
      { title: "Stok", href: "/stock" },
      { title: "Cek Stok", href: "/stock/count" },
    ],
  },
  {
    title: "Laporan Keuangan",
    shortTitle: "Keuangan",
    href: "/finance",
    icon: Wallet,
  },
  {
    title: "Activities",
    shortTitle: "Activities",
    href: "/activities",
    icon: History,
  },
];
