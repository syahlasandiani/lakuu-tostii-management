-- Status baru "dibatalkan" untuk kiriman. Dipisah dari migrasi berikutnya karena nilai enum baru
-- baru boleh dipakai (CHECK, indeks) setelah transaksi yang menambahkannya selesai.
ALTER TYPE "ShipmentStatus" ADD VALUE 'cancelled';
