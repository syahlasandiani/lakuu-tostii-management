import type { WasteReason } from "@/generated/prisma/enums";

// Label kategori waste untuk tampilan, urut seperti pilihan di form.
export const wasteReasonLabel: Record<WasteReason, string> = {
  expired: "Kedaluwarsa",
  damaged: "Rusak",
  spilled: "Tumpah",
  production_error: "Salah produksi",
  tester: "Tester",
  staff_meal: "Makan karyawan",
};

export const wasteReasonOptions = Object.entries(wasteReasonLabel).map(([value, label]) => ({
  value: value as WasteReason,
  label,
}));
