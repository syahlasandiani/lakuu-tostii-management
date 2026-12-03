-- Jenis mutasi baru: waste. Dipisah dari migrasi berikutnya karena nilai enum baru baru boleh
-- dipakai setelah transaksi yang menambahkannya selesai.
ALTER TYPE "MovementType" ADD VALUE 'waste';
