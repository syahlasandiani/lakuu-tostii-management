import {
  BadgeDollarSign,
  Boxes,
  Clock,
  CalendarCheck,
  ChartLine,
  ClipboardCheck,
  FileWarning,
  HandCoins,
  History,
  House,
  LayoutDashboard,
  Package,
  Receipt,
  ShoppingCart,
  Store,
  Truck,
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

// Menu Super Admin. Halaman fitur berikutnya ditambahkan ke grupnya saat dibuat.
export const superNav: NavGroup[] = [
  {
    label: "Ringkasan",
    items: [
      {
        title: "Dashboard",
        shortTitle: "Dashboard",
        href: "/super/dashboard",
        icon: LayoutDashboard,
      },
      {
        title: "Laporan harian",
        shortTitle: "Harian",
        href: "/super/daily",
        icon: CalendarCheck,
      },
    ],
  },
  {
    label: "Stok",
    items: [
      { title: "Stok saat ini", shortTitle: "Stok", href: "/super/stock", icon: Package },
      { title: "Pembelian", shortTitle: "Pembelian", href: "/super/purchases", icon: ShoppingCart },
      { title: "Pengiriman", shortTitle: "Pengiriman", href: "/super/shipments", icon: Truck },
      {
        title: "Tinjau penyesuaian",
        shortTitle: "Tinjau",
        href: "/super/stock/review",
        icon: FileWarning,
      },
    ],
  },
  {
    label: "Keuangan",
    items: [
      { title: "Laba rugi", shortTitle: "Laba rugi", href: "/super/profit-loss", icon: ChartLine },
      { title: "Pemasukan", shortTitle: "Pemasukan", href: "/super/revenue", icon: Wallet },
      { title: "Operasional", shortTitle: "Operasional", href: "/super/expenses", icon: Receipt },
      {
        title: "Reimburse",
        shortTitle: "Reimburse",
        href: "/super/reimbursements",
        icon: HandCoins,
      },
      { title: "Gaji", shortTitle: "Gaji", href: "/super/payroll", icon: BadgeDollarSign },
    ],
  },
  {
    label: "Master data",
    items: [
      { title: "Barang", shortTitle: "Barang", href: "/super/master/items", icon: Boxes },
      { title: "Karyawan", shortTitle: "Karyawan", href: "/super/master/employees", icon: Users },
      { title: "Outlet", shortTitle: "Outlet", href: "/super/master/outlets", icon: Store },
    ],
  },
  {
    label: "Sistem",
    items: [
      { title: "Riwayat perubahan", shortTitle: "Riwayat", href: "/super/audit", icon: History },
    ],
  },
];

// Menu admin outlet: beranda, tiga tugas harian, dan stok outlet.
export const outletNav: NavGroup[] = [
  {
    label: "Menu",
    items: [
      { title: "Beranda", shortTitle: "Beranda", href: "/outlet/home", icon: House },
      { title: "Cek Stok", shortTitle: "Cek Stok", href: "/outlet/count", icon: ClipboardCheck },
      { title: "Pemasukan", shortTitle: "Pemasukan", href: "/outlet/revenue", icon: Wallet },
      { title: "Absensi", shortTitle: "Absensi", href: "/outlet/attendance", icon: Clock },
      { title: "Stok", shortTitle: "Stok", href: "/outlet/stock", icon: Package },
    ],
  },
];

// Navigasi bawah di HP: paling banyak empat menu.
// Pembelian sering dicatat dari HP saat belanja, jadi masuk navigasi bawah.
export const superMobileNav: NavItem[] = [
  superNav[0].items[0],
  superNav[1].items[0],
  superNav[1].items[1],
  { ...superNav[3].items[0], shortTitle: "Master" },
];
// HP: empat menu; halaman Stok dibuka dari beranda.
export const outletMobileNav: NavItem[] = outletNav[0].items.slice(0, 4);
