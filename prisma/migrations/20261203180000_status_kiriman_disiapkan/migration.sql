-- Status baru "disiapkan" untuk kiriman. Dipisah dari migrasi berikutnya karena nilai enum baru
-- baru boleh dipakai setelah transaksi yang menambahkannya selesai.
ALTER TYPE "ShipmentStatus" ADD VALUE 'prepared' BEFORE 'in_transit';
