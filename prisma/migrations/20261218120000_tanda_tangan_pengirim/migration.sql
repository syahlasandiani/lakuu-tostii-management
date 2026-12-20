-- Tanda tangan pengirim dan pengantar saat menekan Kirim (keputusan 18 Desember 2026): barang baru
-- bisa berangkat setelah pengirim dan pengantar menandatangani, sama seperti penerima wajib
-- menandatangani sebelum Diterima. Kolom kosong untuk kiriman lama sebelum aturan ini.
ALTER TABLE "shipments" ADD COLUMN "sender_name" TEXT;
ALTER TABLE "shipments" ADD COLUMN "sender_signature" TEXT;
ALTER TABLE "shipments" ADD COLUMN "carrier_signature" TEXT;
