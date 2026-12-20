// Satu ukuran tabel untuk semua halaman: kepala dan baris setinggi 55 px (deret Fibonacci).
// Baris kepala berlatar cokelat latte dengan teks cokelat tua supaya kepala tabel menonjol dari isinya.
export const headRow = "bg-latte";
export const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-semibold text-latte-foreground first:rounded-l-lg last:rounded-r-lg";
export const bodyCell = "h-[3.4375rem] px-fib-2 py-fib-1 text-sm";
// Aturan perataan semua tabel (keputusan 18 Desember 2026): teks rata kiri, angka rata kanan
// (judul kolomnya ikut), dan kolom Status rata tengah.
export const numberCell = "text-right";
export const statusCell = "text-center";
// Tindakan di ujung baris berupa tautan teks, sama dengan "Rincian ›" (keputusan 18 Desember 2026),
// bukan tombol berbingkai. Tinggi 44 px supaya tetap mudah ditekan.
const rowActionBase =
  "inline-flex h-11 items-center gap-1 rounded-md px-1 text-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4";
export const rowAction = `${rowActionBase} text-primary`;
export const rowActionDanger = `${rowActionBase} text-destructive`;

// Tabel daftar catatan (Kiriman, Pembelian, Permintaan) memakai urutan dan lebar kolom yang sama,
// supaya kolom tetap sejajar saat pindah halaman (keputusan 20 Desember 2026): Tanggal (nomor
// dokumen di bawahnya), Barang, lokasi, Dicatat/Diminta oleh, kolom khusus fitur, lalu Rincian.
export const recordColumns = [19, 27, 14, 14, 16, 10];
// Tanpa kolom lokasi (admin outlet hanya melihat outletnya sendiri): lebarnya pindah ke Barang.
export const recordColumnsNoLocation = [19, 41, 14, 16, 10];
// Ringkasan barang boleh dua baris, supaya "+2 lainnya" tidak terpotong.
export const itemSummaryText = "line-clamp-2 break-words";
