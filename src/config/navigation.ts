import {
  ClipboardCheck,
  Database,
  History,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";

// Susunan menu (6 Desember 2026): menu di sidebar rata tanpa submenu, dikelompokkan menurut
// pekerjaan. Halaman yang satu alur menjadi tab di dalam satu menu (SectionTabs), dengan nama yang
// sama di kedua peran: "Rekap Stok" untuk urusan cek fisik, "Pengiriman" untuk kiriman dan
// permintaan. Alamat halaman tidak berubah.

// Satu tab di dalam menu. match: alamat lain yang juga membuat tab ini aktif.
export type TabItem = { title: string; href: string; match?: string[] };

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  // Alamat lain milik menu ini (halaman di tab-tabnya), supaya menu tetap tersorot.
  match?: string[];
};

export type NavGroup = { label: string; items: NavItem[] };

export const sectionTabs = {
  // Super Admin
  stock: [
    { title: "Stok Barang", href: "/super/stock", match: ["/super/stock/opening"] },
    { title: "Pemakaian", href: "/super/stock/usage" },
  ],
  recap: [
    // Super Admin tidak mengisi rekap stok outlet; ia memeriksa dan mengoreksinya.
    { title: "Rekap Outlet", href: "/super/stock/counts" },
    { title: "Opname Pusat", href: "/super/stock/stocktake" },
    { title: "Barang Terbuang", href: "/super/stock/waste" },
  ],
  shipping: [
    { title: "Kiriman", href: "/super/stock/shipments" },
    // Permintaan outlet disetujui dengan membuat kiriman.
    { title: "Permintaan", href: "/super/stock/requests" },
  ],
  master: [
    { title: "Barang", href: "/super/items" },
    { title: "Kategori", href: "/super/items/categories" },
    { title: "Akun", href: "/super/accounts" },
  ],
  // Admin outlet
  outletRecap: [
    { title: "Rekap Stok", href: "/outlet/counts" },
    { title: "Barang Terbuang", href: "/outlet/counts/waste" },
  ],
  outletShipping: [
    { title: "Kiriman Masuk", href: "/outlet/shipments" },
    { title: "Permintaan", href: "/outlet/requests" },
  ],
} satisfies Record<string, TabItem[]>;

export type SectionKey = keyof typeof sectionTabs;

const paths = (tabs: TabItem[]) => tabs.flatMap((tab) => [tab.href, ...(tab.match ?? [])]);

export const superNav: NavGroup[] = [
  {
    label: "Operasional Harian",
    items: [
      {
        title: "Dashboard",
        href: "/super/dashboard",
        icon: LayoutDashboard,
      },
      {
        title: "Stok",
        href: "/super/stock",
        icon: Package,
        match: paths(sectionTabs.stock),
      },
      {
        title: "Rekap Stok",
        href: "/super/stock/counts",
        icon: ClipboardCheck,
        match: paths(sectionTabs.recap),
      },
      {
        title: "Pengiriman",
        href: "/super/stock/shipments",
        icon: Truck,
        match: paths(sectionTabs.shipping),
      },
      {
        title: "Pembelian",
        href: "/super/stock/purchases",
        icon: ShoppingCart,
      },
    ],
  },
  {
    label: "Pengaturan",
    items: [
      {
        title: "Data Master",
        href: "/super/items",
        icon: Database,
        match: paths(sectionTabs.master),
      },
    ],
  },
  {
    label: "Pengawasan",
    items: [
      {
        title: "Riwayat Aktivitas",
        href: "/super/audit",
        icon: History,
      },
    ],
  },
];

// Admin outlet: terima kiriman dulu, baru rekap stok; lalu riwayat aktivitas outlet itu.
export const outletNav: NavGroup[] = [
  {
    label: "Operasional Harian",
    items: [
      {
        title: "Dashboard",
        href: "/outlet/dashboard",
        icon: LayoutDashboard,
      },
      {
        title: "Pengiriman",
        href: "/outlet/shipments",
        icon: Truck,
        match: paths(sectionTabs.outletShipping),
      },
      {
        title: "Rekap Stok",
        href: "/outlet/counts",
        icon: ClipboardCheck,
        match: paths(sectionTabs.outletRecap),
      },
    ],
  },
  {
    label: "Pengawasan",
    items: [{ title: "Riwayat Aktivitas", href: "/outlet/audit", icon: History }],
  },
];
