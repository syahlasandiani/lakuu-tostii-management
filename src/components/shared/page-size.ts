// Pilihan jumlah baris per halaman di semua tabel panjang (DESIGN.md: 10, 25, atau 50 baris).
export const PAGE_SIZE_OPTIONS = [10, 25, 50];
export const DEFAULT_PAGE_SIZE = 25;

// Jumlah baris dari alamat halaman; nilai di luar pilihan kembali ke bawaan.
export function parsePageSize(value: unknown): number {
  const size = Number(value);
  return PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE;
}
