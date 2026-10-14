// DATA CONTOH untuk tahap desain tampilan.
import type { Activity } from "@/features/activities/types";
import { formatClock, formatDateTime, formatLongDate, toDateKey } from "@/lib/format";

export const activityDataTypes = [
  "Cek Stok",
  "Pembelian",
  "Pengiriman",
  "Laporan Keuangan",
  "Master Barang",
  "Harga",
];

type Seed = Omit<
  Activity,
  "id" | "timestamp" | "dateKey" | "timeLabel" | "dayLabel" | "clockLabel"
> & {
  // Berapa menit sebelum saat ini kejadiannya.
  minutesAgo: number;
};

const H = 60;
const D = 24 * 60;

const seeds: Seed[] = [
  {
    minutesAgo: 12,
    user: "Admin Lakuu",
    warehouse: "lakuu",
    dataType: "Cek Stok",
    action: "create",
    subject: "Sesi hari ini",
    newValue: "Selesai, 9 barang diisi",
  },
  {
    minutesAgo: 35,
    user: "Admin Lakuu",
    warehouse: "lakuu",
    dataType: "Laporan Keuangan",
    action: "create",
    subject: "Laporan harian",
    newValue: "Pemasukan Rp 1.487.600",
  },
  {
    minutesAgo: 1 * H + 5,
    user: "Super Admin",
    warehouse: "tostii",
    dataType: "Pengiriman",
    action: "create",
    subject: "Gula",
    newValue: "3 kg dari Pusat",
  },
  {
    minutesAgo: 1 * H + 6,
    user: "Super Admin",
    warehouse: "tostii",
    dataType: "Pengiriman",
    action: "create",
    subject: "Susu UHT",
    newValue: "6 liter dari Pusat",
  },
  {
    minutesAgo: 2 * H + 20,
    user: "Super Admin",
    warehouse: "lakuu",
    dataType: "Pembelian",
    action: "approve",
    subject: "Es Batu, 5 pack",
    oldValue: "Menunggu",
    newValue: "Disetujui",
  },
  {
    minutesAgo: 3 * H + 40,
    user: "Admin Lakuu",
    warehouse: "lakuu",
    dataType: "Pembelian",
    action: "create",
    subject: "Es Batu, 5 pack",
    newValue: "Menunggu persetujuan",
  },
  {
    minutesAgo: 5 * H,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Pembelian",
    action: "create",
    subject: "Gula",
    newValue: "10 kg",
  },
  {
    minutesAgo: 5 * H + 2,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Pembelian",
    action: "create",
    subject: "Telur",
    newValue: "2 kret (60 pcs)",
  },
  {
    minutesAgo: 6 * H + 15,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Harga",
    action: "update",
    subject: "Telur",
    oldValue: "Rp 2.000 per pcs",
    newValue: "Rp 2.200 per pcs",
  },
  {
    minutesAgo: 1 * D + 30,
    user: "Admin Tostii",
    warehouse: "tostii",
    dataType: "Cek Stok",
    action: "update",
    subject: "Gula",
    oldValue: "6 kg",
    newValue: "5 kg",
  },
  {
    minutesAgo: 1 * D + 2 * H,
    user: "Admin Tostii",
    warehouse: "tostii",
    dataType: "Cek Stok",
    action: "create",
    subject: "Sesi kemarin",
    newValue: "Selesai, 12 barang diisi",
  },
  {
    minutesAgo: 1 * D + 2 * H + 20,
    user: "Admin Tostii",
    warehouse: "tostii",
    dataType: "Laporan Keuangan",
    action: "create",
    subject: "Laporan harian",
    newValue: "Pemasukan Rp 1.310.200",
  },
  {
    minutesAgo: 1 * D + 4 * H,
    user: "Super Admin",
    warehouse: "tostii",
    dataType: "Laporan Keuangan",
    action: "update",
    subject: "Setor tunai",
    oldValue: "Rp 30.000",
    newValue: "Rp 3.000",
    reason: "Salah ketik, dicocokkan dengan bukti setor",
  },
  {
    minutesAgo: 1 * D + 7 * H,
    user: "Super Admin",
    warehouse: "lakuu",
    dataType: "Pembelian",
    action: "reject",
    subject: "Galon, 2 pcs",
    oldValue: "Menunggu",
    newValue: "Ditolak",
    reason: "Nota tidak terbaca",
  },
  {
    minutesAgo: 2 * D + 1 * H,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Master Barang",
    action: "create",
    subject: "Choco Powder",
    newValue: "Satuan dasar gram",
  },
  {
    minutesAgo: 2 * D + 3 * H,
    user: "Super Admin",
    warehouse: "lakuu",
    dataType: "Pengiriman",
    action: "cancel",
    subject: "Beef Patty, 2 pack",
    oldValue: "Terkirim",
    newValue: "Dibatalkan",
    reason: "Salah pilih outlet tujuan",
  },
  {
    minutesAgo: 2 * D + 5 * H,
    user: "Admin Lakuu",
    warehouse: "lakuu",
    dataType: "Cek Stok",
    action: "create",
    subject: "Sesi hari itu",
    newValue: "Selesai tanpa perubahan",
  },
  {
    minutesAgo: 3 * D + 2 * H,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Master Barang",
    action: "update",
    subject: "SKM",
    oldValue: "Dua baris (1 kg dan 2,5 kg)",
    newValue: "Satu baris dengan dua kemasan",
  },
  {
    minutesAgo: 3 * D + 6 * H,
    user: "Admin Tostii",
    warehouse: "tostii",
    dataType: "Cek Stok",
    action: "create",
    subject: "Sesi hari itu",
    newValue: "Libur",
  },
  {
    minutesAgo: 4 * D + 1 * H,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Harga",
    action: "update",
    subject: "Gula",
    oldValue: "Rp 16.500 per kg",
    newValue: "Rp 17.000 per kg",
  },
  {
    minutesAgo: 5 * D + 3 * H,
    user: "Super Admin",
    warehouse: "tostii",
    dataType: "Pengiriman",
    action: "create",
    subject: "Cup",
    newValue: "4 slop (200 pcs) dari Pusat",
  },
  {
    minutesAgo: 6 * D + 2 * H,
    user: "Admin Lakuu",
    warehouse: "lakuu",
    dataType: "Laporan Keuangan",
    action: "create",
    subject: "Laporan harian",
    newValue: "Pemasukan Rp 1.420.000",
  },
  {
    minutesAgo: 8 * D + 4 * H,
    user: "Super Admin",
    warehouse: "central",
    dataType: "Pembelian",
    action: "create",
    subject: "Minyak Goreng",
    newValue: "6 liter",
  },
];

export function getDummyActivities(now: Date): Activity[] {
  const todayKey = toDateKey(now);
  const yesterdayKey = toDateKey(new Date(now.getTime() - D * 60 * 1000));

  return seeds.map(({ minutesAgo, ...seed }, index) => {
    const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
    const dateKey = toDateKey(time);
    return {
      ...seed,
      id: seeds.length - index,
      timestamp: time.toISOString(),
      dateKey,
      timeLabel: formatDateTime(time),
      dayLabel:
        dateKey === todayKey
          ? "Hari ini"
          : dateKey === yesterdayKey
            ? "Kemarin"
            : formatLongDate(time),
      clockLabel: formatClock(time),
    };
  });
}
