-- Jenis hitung fisik baru: opname Gudang Pusat. Dipisah dari migrasi berikutnya karena nilai enum
-- baru baru boleh dipakai setelah transaksi yang menambahkannya selesai.
ALTER TYPE "CountType" ADD VALUE 'stocktake';
