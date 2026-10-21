import {
  Boxes,
  CalendarCheck,
  ChartLine,
  ClipboardCheck,
  Clock,
  FileWarning,
  History,
  House,
  LayoutDashboard,
  Package,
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
  // Alamat lain yang juga membuat menu ini aktif (misalnya tab di dalamnya).
  match?: string[];
};

export type NavGroup = { label: string; items: NavItem[] };

// Tab Laporan Keuangan: satu menu, lima tab (spesifikasi: modul Laporan Keuangan).
export const financeTabs = [
  { title: "Laba Rugi", href: "/super/profit-loss" },
  { title: "Pemasukan", href: "/super/revenue" },
  { title: "Biaya Operasional", href: "/super/expenses" },
  { title: "Reimburse", href: "/super/reimbursements" },
  { title: "Gaji", href: "/super/payroll" },
] as const;

// Menu Super Admin. Nama memakai istilah umum dan formal.
export const superNav: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      {
        title: "Dashboard",
        shortTitle: "Dashboard",
        href: "/super/dashboard",
        icon: LayoutDashboard,
      },
      {
        title: "Laporan Harian",
        shortTitle: "Harian",
        href: "/super/daily",
        icon: CalendarCheck,
      },
      { title: "Stok", shortTitle: "Stok", href: "/super/stock", icon: Package },
      { title: "Pembelian", shortTitle: "Pembelian", href: "/super/purchases", icon: ShoppingCart },
      { title: "Pengiriman", shortTitle: "Pengiriman", href: "/super/shipments", icon: Truck },
      {
        title: "Penyesuaian Stok",
        shortTitle: "Penyesuaian",
        href: "/super/stock/review",
        icon: FileWarning,
      },
    ],
  },
  {
    label: "Data Master",
    items: [
      { title: "Barang", shortTitle: "Barang", href: "/super/master/items", icon: Boxes },
      { title: "Karyawan", shortTitle: "Karyawan", href: "/super/master/employees", icon: Users },
      { title: "Outlet", shortTitle: "Outlet", href: "/super/master/outlets", icon: Store },
    ],
  },
  {
    label: "Keuangan",
    items: [
      {
        title: "Laporan Keuangan",
        shortTitle: "Keuangan",
        href: financeTabs[0].href,
        icon: ChartLine,
        match: financeTabs.map((tab) => tab.href),
      },
    ],
  },
  {
    label: "Sistem",
    items: [
      {
        title: "Riwayat Aktivitas",
        shortTitle: "Riwayat",
        href: "/super/audit",
        icon: History,
      },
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

// Navigasi bawah di HP: tiga menu yang paling sering dipakai, lalu tombol Menu untuk semuanya.
// Pembelian sering dicatat dari HP saat belanja.
const superItem = (href: string) =>
  superNav.flatMap((group) => group.items).find((item) => item.href === href)!;
export const superMobileNav: NavItem[] = [
  superItem("/super/dashboard"),
  superItem("/super/daily"),
  superItem("/super/purchases"),
];
// HP: empat menu; halaman Stok dibuka dari beranda.
export const outletMobileNav: NavItem[] = outletNav[0].items.slice(0, 4);
