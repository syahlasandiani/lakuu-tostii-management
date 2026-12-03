import {
  Boxes,
  ClipboardCheck,
  History,
  LayoutDashboard,
  Package,
  PackagePlus,
  Trash2,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  // Label pendek untuk navigasi bawah di HP.
  shortTitle: string;
  href: string;
  icon: LucideIcon;
  // Submenu di sidebar (misalnya Stok: Stok Barang, Pemakaian, Pembelian, Pengiriman).
  children?: TabItem[];
};

export type NavGroup = { label: string; items: NavItem[] };

// Halaman di dalam satu menu (misalnya Stok: Stok Barang, Pembelian, Pengiriman).
export type TabItem = { title: string; href: string };

// Halaman di dalam menu Stok dan Barang. Tampil sebagai submenu di sidebar.
export const stockTabs: TabItem[] = [
  { title: "Stok Barang", href: "/super/stock" },
  // Super Admin tidak mengisi rekap stok; ia hanya mengoreksi laporan outlet (spesifikasi 3.8).
  { title: "Koreksi Rekap", href: "/super/stock/counts" },
  // Hitung fisik berkala Gudang Pusat; selisihnya menjadi penyesuaian.
  { title: "Opname Pusat", href: "/super/stock/stocktake" },
  // Barang terbuang per kejadian di semua lokasi, dengan kategori.
  { title: "Waste", href: "/super/stock/waste" },
  { title: "Pemakaian", href: "/super/stock/usage" },
  // Barang Pusat di bawah stok minimum dengan saran beli sampai stok maksimum.
  { title: "Daftar Belanja", href: "/super/stock/shopping" },
  { title: "Pembelian", href: "/super/stock/purchases" },
  { title: "Pengiriman", href: "/super/stock/shipments" },
  // Permintaan barang dari outlet; disetujui dengan membuat kiriman.
  { title: "Permintaan Outlet", href: "/super/stock/requests" },
];

export const itemTabs: TabItem[] = [
  { title: "Daftar Barang", href: "/super/items" },
  { title: "Kategori", href: "/super/items/categories" },
];

// Menu Super Admin: lima menu dalam tiga kelompok. Halaman lain dibuka lewat submenu di sidebar,
// supaya daftar menu utama tetap pendek.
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
    ],
  },
  {
    label: "Data Master",
    items: [
      {
        title: "Barang",
        shortTitle: "Barang",
        href: "/super/items",
        icon: Boxes,
        children: itemTabs,
      },
      { title: "Akun", shortTitle: "Akun", href: "/super/accounts", icon: Users },
    ],
  },
  {
    label: "Pengawasan",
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

// Menu admin outlet, dikelompokkan seperti menu Super Admin: pekerjaan harian (urut sesuai alur:
// terima kiriman dulu, baru rekap; minta barang bila perlu), lalu riwayat aktivitas outlet itu.
export const outletNav: NavGroup[] = [
  {
    label: "Operasional Harian",
    items: [
      {
        title: "Dashboard",
        shortTitle: "Dashboard",
        href: "/outlet/dashboard",
        icon: LayoutDashboard,
      },
      { title: "Kiriman Masuk", shortTitle: "Kiriman", href: "/outlet/shipments", icon: Truck },
      {
        title: "Rekap Stok",
        shortTitle: "Rekap Stok",
        href: "/outlet/counts",
        icon: ClipboardCheck,
      },
      { title: "Waste", shortTitle: "Waste", href: "/outlet/waste", icon: Trash2 },
      {
        title: "Permintaan Stok",
        shortTitle: "Minta",
        href: "/outlet/requests",
        icon: PackagePlus,
      },
    ],
  },
  {
    label: "Pengawasan",
    items: [
      { title: "Riwayat Aktivitas", shortTitle: "Riwayat", href: "/outlet/audit", icon: History },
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
  superItem("/super/items"),
];
// Admin outlet: empat menu harian yang paling sering dipakai, lalu "Menu" berisi semuanya
// (Permintaan Stok dan Riwayat Aktivitas), karena enam tab terlalu sempit di HP.
const outletItem = (href: string) =>
  outletNav.flatMap((group) => group.items).find((item) => item.href === href)!;
export const outletMobileNav: NavItem[] = [
  outletItem("/outlet/dashboard"),
  outletItem("/outlet/shipments"),
  outletItem("/outlet/counts"),
  outletItem("/outlet/waste"),
];
