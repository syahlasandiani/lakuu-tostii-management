import "server-only";

import type { Tx } from "@/server/db";
import type { DateKey } from "@/server/time";

export type StockPair = { warehouseId: number; itemId: number };

// Dipanggil setiap kali data sumber stok (pembelian, pengiriman, retur, rusak, hitung fisik)
// bertanggal D berubah. Di Milestone 4 fungsi ini menghitung ulang mutasi pemakaian dari
// hitung fisik pada atau setelah D (briefing: Hitung ulang mutasi dari hitung fisik).
// Sampai hitung fisik bisa disimpan, belum ada yang perlu dihitung ulang.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- parameter dipakai mulai Milestone 4
export async function recalculateFrom(_tx: Tx, _pairs: StockPair[], _fromDate: DateKey) {}
