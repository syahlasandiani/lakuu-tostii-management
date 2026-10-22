import {
  Boxes,
  ClipboardCheck,
  Clock,
  House,
  Landmark,
  LayoutDashboard,
  Package,
  Receipt,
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
};

export type NavGroup = { label: string; items: NavItem[] };

// Tab di dalam satu menu (misalnya Stok: Stok, Pembelian, Pengiriman).
export type TabItem = { title: string; href: string };

// Menu Super Admin sesuai spesifikasi 5.1: enam menu dalam tiga kelompok. Halaman lain dibuka
// lewat tab di dalam menunya, supaya daftar menu tetap pendek.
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
      { title: "Stok", shortTitle: "Stok", href: "/super/stock", icon: Package },
      { title: "Operasional", shortTitle: "Operasional", href: "/super/expenses", icon: Receipt },
    ],
  },
  {
    label: "Data Master",
    items: [
      { title: "Karyawan", shortTitle: "Karyawan", href: "/super/employees", icon: Users },
      { title: "Barang", shortTitle: "Barang", href: "/super/items", icon: Boxes },
    ],
  },
  {
    label: "Keuangan",
    items: [
      {
        title: "Laporan Keuangan",
        shortTitle: "Keuangan",
        href: "/super/finance",
        icon: Landmark,
      },
    ],
  },
];

export const stockTabs: TabItem[] = [
  { title: "Stok", href: "/super/stock" },
  { title: "Pembelian", href: "/super/stock/purchases" },
  { title: "Pengiriman", href: "/super/stock/shipments" },
];

export const itemTabs: TabItem[] = [
  { title: "Barang", href: "/super/items" },
  { title: "Kategori", href: "/super/items/categories" },
  { title: "Impor Excel", href: "/super/items/import" },
];

export const financeTabs: TabItem[] = [
  { title: "Laba Rugi", href: "/super/finance/profit-loss" },
  { title: "Pemasukan", href: "/super/finance/revenue" },
  { title: "Pembelian dan Reimburse", href: "/super/finance/reimbursements" },
  { title: "Operasional", href: "/super/finance/expenses" },
  { title: "Gaji", href: "/super/finance/payroll" },
  { title: "Riwayat Aktivitas", href: "/super/finance/audit" },
];

// Menu karyawan (admin outlet): dashboard dan tiga laporan harian.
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
