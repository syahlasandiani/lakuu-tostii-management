import type { WarehouseSlug } from "@/config/warehouses";

export type ActivityAction = "create" | "update" | "approve" | "reject" | "cancel";

// Satu baris log perubahan (Bagian 15.2): siapa, kapan, data apa, nilai lama menjadi nilai baru.
export type Activity = {
  id: number;
  // Waktu dalam bentuk ISO; dihitung di server.
  timestamp: string;
  // Tanggal WIB "2026-10-12" untuk filter tanggal.
  dateKey: string;
  // Waktu lengkap untuk ekspor, misalnya "12 Okt 2026, 21.45".
  timeLabel: string;
  // Judul kelompok hari: "Hari ini", "Kemarin", atau tanggal lengkap.
  dayLabel: string;
  // Jam saja, misalnya "21.45".
  clockLabel: string;
  user: string;
  warehouse: WarehouseSlug;
  dataType: string;
  action: ActivityAction;
  subject: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
};
