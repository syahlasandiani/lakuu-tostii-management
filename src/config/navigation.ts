import {
  Boxes,
  ClipboardCheck,
  Truck,
  Clock,
  House,
  ChartPie,
  LayoutDashboard,
  Package,
  HandCoins,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  // Label pendek untuk navigasi bawah di HP.
  shortTitle: string;
  href: string;
  icon: LucideIcon;
  // Submenu di sidebar (misalnya Stok: Stok Barang, Pembelian, Pengiriman).
  children?: TabItem[];
};

export type NavGroup = { label: string; items: NavItem[] };

// Halaman di dalam satu menu (misalnya Stok: Stok Barang, Pembelian, Pengiriman).
export type TabItem = { title: string; href: string };

// Halaman di dalam menu Stok, Barang, dan Laporan Keuangan. Tampil sebagai submenu di sidebar.
export const stockTabs: TabItem[] = [
  { title: "Stok Barang", href: "/super/stock" },
  { title: "Pembelian", href: "/super/stock/purchases" },
  { title: "Pengiriman", href: "/super/stock/shipments" },
];

export const itemTabs: TabItem[] = [
  { title: "Daftar Barang", href: "/super/items" },
  { title: "Kategori", href: "/super/items/categories" },
  { title: "Impor Excel", href: "/super/items/import" },
];

export const financeTabs: TabItem[] = [
  { title: "Laba Rugi", href: "/super/finance/profit-loss" },
  { title: "Pemasukan", href: "/super/finance/revenue" },
  { title: "Pembelian dan Reimburse", href: "/super/finance/reimbursements" },
  { title: "Biaya Operasional", href: "/super/finance/expenses" },
  { title: "Gaji", href: "/super/finance/payroll" },
  { title: "Riwayat Aktivitas", href: "/super/finance/audit" },
];

// Menu Super Admin sesuai spesifikasi 5.1: enam menu dalam tiga kelompok. Halaman lain dibuka
// lewat submenu di sidebar, supaya daftar menu utama tetap pendek.
export const superNav: NavGroup[] = [
  {
    label: "Operasional Harian",
    items: [
      {
        title: "Dashboard",
        shortTitle: "Dashboard",
        href: "/super/dashboard",
        icon: LayoutDashboard,
      },
      {
        title: "Stok",
        shortTitle: "Stok",
        href: "/super/stock",
        icon: Package,
        children: stockTabs,
      },
      { title: "Operasional", shortTitle: "Operasional", href: "/super/expenses", icon: HandCoins },
    ],
  },
  {
    label: "Data Master",
    items: [
      { title: "Karyawan", shortTitle: "Karyawan", href: "/super/employees", icon: Users },
      {
        title: "Barang",
        shortTitle: "Barang",
        href: "/super/items",
        icon: Boxes,
        children: itemTabs,
      },
    ],
  },
  {
    label: "Keuangan",
    items: [
      {
        title: "Laporan Keuangan",
        shortTitle: "Keuangan",
        href: "/super/finance",
        icon: ChartPie,
        children: financeTabs,
      },
    ],
  },
];

// Menu karyawan (admin outlet): dashboard, tiga laporan harian, dan kiriman masuk dari Gudang Pusat.
export const outletNav: NavGroup[] = [
  {
    label: "Menu",
    items: [
      { title: "Dashboard", shortTitle: "Dashboard", href: "/outlet/home", icon: House },
      {
        title: "Laporan Pemasukan",
        shortTitle: "Pemasukan",
        href: "/outlet/revenue",
        icon: Wallet,
      },
      {
        title: "Rekap Stok",
        shortTitle: "Rekap Stok",
        href: "/outlet/count",
        icon: ClipboardCheck,
      },
      { title: "Absensi", shortTitle: "Absensi", href: "/outlet/attendance", icon: Clock },
      { title: "Kiriman Masuk", shortTitle: "Kiriman", href: "/outlet/shipments", icon: Truck },
    ],
  },
];

// Navigasi bawah di HP. Super Admin: tiga menu yang paling sering dipakai, lalu tombol Menu
// untuk semuanya. Pembelian (tab di Stok) sering dicatat dari HP saat belanja.
const superItem = (href: string) =>
  superNav.flatMap((group) => group.items).find((item) => item.href === href)!;
export const superMobileNav: NavItem[] = [
  superItem("/super/dashboard"),
  superItem("/super/stock"),
  superItem("/super/finance"),
];
export const outletMobileNav: NavItem[] = outletNav[0].items;
