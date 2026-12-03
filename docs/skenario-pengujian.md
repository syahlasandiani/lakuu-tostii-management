# Skenario Pengujian Sistem Manajemen Stok Lakuu dan Tostii

Metode: pengujian kotak hitam (_black box_). Setiap skenario dijalankan lewat antarmuka aplikasi,
lalu hasil yang tampil dibandingkan dengan hasil yang diharapkan. Kolom **Hasil** diisi saat
pengujian: **Sesuai** atau **Tidak sesuai** (dengan catatan).

## A. Persiapan pengujian

| Data              | Isi                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Akun Super Admin  | SA1 (dan SA2 untuk uji bersamaan)                                                                           |
| Akun admin outlet | AO-T (Tostii Soedarto), AO-L (Lakuu FIB), AO-X (akun yang akan dinonaktifkan)                               |
| Gudang            | Pusat, Tostii, Lakuu                                                                                        |
| Barang uji        | B1 satuan gram (terdaftar di Pusat dan Tostii), B2 satuan pcs (Pusat dan Tostii), B3 hanya di Lakuu         |
| Stok awal         | Sudah diisi untuk ketiga gudang, kecuali skenario bagian F                                                  |
| Berkas nota       | `nota.jpg` (< 5 MB), `nota-besar.jpg` (> 5 MB), `dokumen.pdf`, `palsu.jpg` (file teks yang diganti namanya) |
| Perangkat         | Laptop (Chrome) dan HP lebar 360 px                                                                         |

Singkatan: **SA** = Super Admin, **AO** = admin outlet, **H** = hari ini, **H-1** = kemarin.

---

## B. Login, sesi, dan kata sandi

| Kode   | Skenario                                 | Langkah / data uji                                                             | Hasil yang diharapkan                                                               | Hasil |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ----- |
| AUT-01 | Login Super Admin berhasil               | Isi email dan kata sandi SA1 yang benar, tekan Masuk                           | Masuk ke `/super/dashboard`                                                         |       |
| AUT-02 | Login admin outlet berhasil              | Login dengan AO-T                                                              | Masuk ke `/outlet/dashboard`, menu hanya Operasional Harian dan Pengawasan          |       |
| AUT-03 | Kata sandi salah                         | Email AO-T, kata sandi salah                                                   | Pesan "Email atau kata sandi salah." dan tetap di halaman login                     |       |
| AUT-04 | Email tidak terdaftar                    | Email `tidakada@contoh.com`                                                    | Pesan yang sama dengan AUT-03 (tidak membocorkan email mana yang terdaftar)         |       |
| AUT-05 | Format email salah                       | Email `fasya@`                                                                 | Pesan "Format email belum benar."                                                   |       |
| AUT-06 | Kata sandi kosong                        | Email benar, kata sandi dikosongkan                                            | Pesan "Kata sandi wajib diisi."                                                     |       |
| AUT-07 | Batas percobaan login                    | Salah kata sandi 5 kali berturut-turut, lalu coba lagi dengan kata sandi benar | Percobaan ke-6 ditolak: "Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit." |       |
| AUT-08 | Login akun nonaktif                      | Login dengan AO-X setelah dinonaktifkan (AKN-06)                               | Pesan "Akun ini tidak aktif."                                                       |       |
| AUT-09 | Akses halaman tanpa login                | Buka `/super/dashboard` dan `/outlet/dashboard` di jendela penyamaran          | Dialihkan ke `/login`                                                               |       |
| AUT-10 | Admin outlet membuka halaman Super Admin | Login AO-T, ketik `/super/stock` atau `/super/accounts` di alamat              | Akses ditolak / dialihkan; data Super Admin tidak tampil                            |       |
| AUT-11 | Super Admin membuka halaman outlet       | Login SA1, buka `/outlet/counts`                                               | Akses ditolak / dialihkan ke wilayah Super Admin                                    |       |
| AUT-12 | Keluar                                   | Tekan Keluar di menu pengguna, lalu tekan tombol Back browser                  | Kembali ke `/login`; halaman sebelumnya tidak bisa dibuka lagi tanpa login          |       |
| AUT-13 | Wajib ganti kata sandi pertama kali      | Login dengan akun baru dari AKN-01 memakai kata sandi sementara                | Langsung dibawa ke `/change-password`; menu lain belum bisa dipakai sebelum diganti |       |
| AUT-14 | Ganti kata sandi berhasil                | Isi kata sandi lama benar, baru 8+ karakter, ulangan sama                      | Kata sandi tersimpan, dibawa ke dashboard; login berikutnya memakai kata sandi baru |       |
| AUT-15 | Kata sandi lama salah                    | Kata sandi lama diisi salah                                                    | Pesan "Kata sandi lama salah."                                                      |       |
| AUT-16 | Kata sandi baru terlalu pendek           | Kata sandi baru `abc123`                                                       | Pesan "Kata sandi minimal 8 karakter."                                              |       |
| AUT-17 | Ulangan tidak sama                       | Baru `rahasia123`, ulangan `rahasia124`                                        | Pesan "Kata sandi baru tidak sama dengan ulangannya."                               |       |
| AUT-18 | Kata sandi baru sama dengan lama         | Baru = lama                                                                    | Pesan "Kata sandi baru harus berbeda dari yang lama."                               |       |
| AUT-19 | Ganti kata sandi memutus sesi lain       | AO-T login di laptop dan HP; ganti kata sandi di laptop; muat ulang di HP      | Sesi di HP berakhir dan diminta login ulang; sesi laptop tetap jalan                |       |

## C. Akun admin outlet (Super Admin)

| Kode   | Skenario                                 | Langkah / data uji                                        | Hasil yang diharapkan                                                                                    | Hasil |
| ------ | ---------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----- |
| AKN-01 | Tambah akun admin outlet                 | Menu Akun › Tambah: nama, email baru, outlet Tostii       | Akun tampil di daftar; kata sandi sementara 12 karakter tampil **sekali**; tercatat di Riwayat Aktivitas |       |
| AKN-02 | Email sudah dipakai                      | Tambah akun dengan email AO-T                             | Pesan "Email … sudah dipakai akun lain."                                                                 |       |
| AKN-03 | Nama atau email kosong / format salah    | Kosongkan nama; email `abc`                               | Pesan "Nama wajib diisi." / "Format email belum benar."                                                  |       |
| AKN-04 | Admin outlet ditempatkan di Gudang Pusat | Pilih gudang Pusat (bila tersedia di pilihan)             | Ditolak: "Admin outlet hanya bisa ditempatkan di outlet, bukan di Gudang Pusat."                         |       |
| AKN-05 | Ubah nama dan outlet akun                | Ubah nama AO-X dan pindahkan ke Lakuu                     | Data berubah; AO-X setelah login melihat data Lakuu, bukan Tostii; perubahan tercatat di log             |       |
| AKN-06 | Nonaktifkan akun                         | AO-X sedang login di browser lain; SA1 menonaktifkan AO-X | Status Nonaktif; sesi AO-X langsung berakhir saat memuat halaman berikutnya                              |       |
| AKN-07 | Reset kata sandi                         | Reset kata sandi AO-X (yang nonaktif)                     | Kata sandi sementara baru tampil sekali; akun aktif lagi; wajib ganti kata sandi saat login              |       |
| AKN-08 | Hapus akun yang belum punya riwayat      | Hapus akun baru dari AKN-01 yang belum pernah dipakai     | Akun hilang permanen dari daftar                                                                         |       |
| AKN-09 | Hapus akun yang sudah punya riwayat      | Hapus AO-T (sudah pernah mengirim rekap)                  | Akun tidak dihapus tetapi dinonaktifkan, riwayatnya tetap ada                                            |       |
| AKN-10 | Akun Super Admin tidak bisa diubah       | Coba ubah / reset / hapus akun SA2 dari menu Akun         | Tidak ada tombolnya, atau ditolak dengan pesan "Akun Super Admin hanya bisa diubah oleh pemiliknya…"     |       |

## D. Kategori

| Kode   | Skenario                 | Langkah / data uji                         | Hasil yang diharapkan                                         | Hasil |
| ------ | ------------------------ | ------------------------------------------ | ------------------------------------------------------------- | ----- |
| KAT-01 | Tambah kategori          | Barang › Kategori › Tambah, nama `Kemasan` | Kategori tampil di daftar dan di pilihan kategori barang      |       |
| KAT-02 | Nama kategori kembar     | Tambah `kemasan` (huruf kecil)             | Pesan "Kategori kemasan sudah ada."                           |       |
| KAT-03 | Nama kategori kosong     | Simpan tanpa nama                          | Pesan "Nama kategori wajib diisi."                            |       |
| KAT-04 | Ubah nama kategori       | Ubah `Kemasan` menjadi `Kemasan Plastik`   | Nama berubah di daftar kategori dan di barang yang memakainya |       |
| KAT-05 | Tidak ada hapus kategori | Periksa halaman Kategori                   | Tidak tersedia tombol hapus                                   |       |

## E. Barang dan harga

| Kode   | Skenario                                    | Langkah / data uji                                                                 | Hasil yang diharapkan                                                                           | Hasil |
| ------ | ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----- |
| BRG-01 | Tambah barang lengkap                       | Kode `gula-01`, nama, kategori, satuan gram, harga `17.000`, gudang Pusat + Tostii | Barang tersimpan, kode menjadi `GULA-01`, terdaftar di dua gudang dengan stok minimum 0         |       |
| BRG-02 | Tambah barang tanpa harga                   | Kosongkan harga                                                                    | Tersimpan; harga tertulis "Belum ada harga"                                                     |       |
| BRG-03 | Kode kembar (beda huruf besar-kecil)        | Kode `GULA-01` lalu `gula-01`                                                      | Pesan "Kode GULA-01 sudah dipakai barang lain."                                                 |       |
| BRG-04 | Kode berkarakter tidak sah                  | Kode `gula 01` atau `gula/01`                                                      | Pesan "Kode hanya huruf, angka, titik, strip, dan garis bawah."                                 |       |
| BRG-05 | Kode lebih dari 30 karakter                 | Kode 31 karakter                                                                   | Pesan "Kode terlalu panjang."                                                                   |       |
| BRG-06 | Kolom wajib kosong                          | Nama, kategori, atau satuan tidak diisi                                            | Pesan wajib diisi / "Pilih satuan."                                                             |       |
| BRG-07 | Format harga salah                          | Harga `17.00`, `17,555`, `-500`, `abc`                                             | Ditolak dengan pesan sesuai (titik hanya ribuan; maks. 2 desimal; tidak boleh < 0; harus angka) |       |
| BRG-08 | Penulisan harga dirapikan                   | Ketik `17000` lalu pindah kolom                                                    | Tertulis ulang `17.000`                                                                         |       |
| BRG-09 | Cari dan saring barang                      | Daftar Barang: cari nama/kode, saring kategori dan status                          | Daftar langsung tersaring tanpa tombol Terapkan                                                 |       |
| BRG-10 | Ubah data barang                            | Ubah nama dan kategori B1                                                          | Data berubah; tercatat di Riwayat Aktivitas dengan data lama dan baru                           |       |
| BRG-11 | Satuan terkunci setelah ada mutasi          | Ubah satuan B1 (sudah punya stok awal) dari gram ke kg                             | Ditolak: "Satuan tidak bisa diubah karena barang ini sudah punya riwayat stok…"                 |       |
| BRG-12 | Tambah harga bertanggal                     | Rincian B1 › Tambah harga `18.000` berlaku mulai tanggal 1 bulan ini               | Harga baru muncul sebagai baris baru; harga lama tetap tersimpan                                |       |
| BRG-13 | Harga di tanggal yang sama                  | Tambah harga lagi dengan tanggal berlaku yang sama                                 | Pesan "Sudah ada harga yang berlaku mulai tanggal itu. Pilih tanggal lain."                     |       |
| BRG-14 | Harga di bulan yang sudah diakhiri          | Tanggal berlaku di bulan yang sudah ditutup                                        | Pesan "Tanggal berlaku harga tidak boleh di bulan yang sudah ditutup."                          |       |
| BRG-15 | Daftarkan barang ke gudang dan stok minimum | Rincian B3: centang Tostii, isi stok minimum `5`                                   | B3 muncul di form Rekap Stok Tostii; status Stok Rendah bila stok < 5                           |       |
| BRG-16 | Cabut barang dari gudang yang punya riwayat | Hilangkan centang Pusat pada B1                                                    | Ditolak: "Barang ini sudah punya riwayat stok di gudang tersebut, jadi tidak bisa dicabut."     |       |
| BRG-17 | Stok minimum tidak sah                      | Stok minimum `abc` atau `-1`                                                       | Ditolak dengan pesan jumlah tidak sah                                                           |       |
| BRG-18 | Hapus barang tanpa riwayat                  | Hapus barang BRG-02                                                                | Barang hilang permanen beserta harga dan pendaftaran gudangnya                                  |       |
| BRG-19 | Hapus barang yang punya riwayat             | Hapus B1                                                                           | Barang tidak dihapus tetapi dinonaktifkan dan disembunyikan dari form isian                     |       |
| BRG-20 | Aktifkan kembali barang                     | Aktifkan B1 yang nonaktif                                                          | B1 kembali muncul di form isian                                                                 |       |
| BRG-21 | Harga tersembunyi dari outlet               | Login AO-T, buka semua menu, periksa juga tab Network/sumber halaman               | Tidak ada nilai rupiah atau harga di layar maupun data yang diterima browser                    |       |

## F. Stok awal (Super Admin)

| Kode   | Skenario                            | Langkah / data uji                                                     | Hasil yang diharapkan                                                                              | Hasil |
| ------ | ----------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----- |
| AWL-01 | Isi stok awal gudang baru           | Stok › Stok Awal: pilih gudang tanpa riwayat, isi semua barang, Simpan | Stok tersimpan; status stok berubah dari "Belum diatur" menjadi Tersedia/Stok Rendah/Habis         |       |
| AWL-02 | Kolom kosong dihitung 0             | Biarkan beberapa barang kosong                                         | Barang kosong tercatat 0 (Habis)                                                                   |       |
| AWL-03 | Tanggal masa depan                  | Tanggal stok awal = besok                                              | Pesan "Tanggal tidak boleh lebih dari hari ini."                                                   |       |
| AWL-04 | Gudang sudah punya riwayat          | Isi stok awal lagi untuk Pusat                                         | Pesan "Gudang ini sudah punya riwayat stok sebelum tanggal tersebut…"                              |       |
| AWL-05 | Isian disimpan sementara di browser | Isi sebagian, muat ulang halaman                                       | Isian masih ada                                                                                    |       |
| AWL-06 | Peringatan meninggalkan halaman     | Isi sebagian, klik menu lain                                           | Muncul peringatan sebelum pindah halaman                                                           |       |
| AWL-07 | Jumlah pcs pecahan                  | B2 (pcs) diisi `2,5`                                                   | Ditolak: barang bersatuan pcs harus bilangan bulat                                                 |       |
| AWL-08 | Transaksi sebelum tanggal stok awal | Setelah stok awal 10 Nov, catat pembelian/pengiriman bertanggal 5 Nov  | Ditolak: "Stok awal … tercatat 10 November 2026, jadi tanggal 5 November 2026 tidak bisa dipakai…" |       |

## G. Pembelian (Super Admin)

| Kode   | Skenario                                          | Langkah / data uji                                                        | Hasil yang diharapkan                                                                                | Hasil |
| ------ | ------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----- |
| PBL-01 | Catat pembelian ke Pusat                          | Tanggal H, B1 `1000` gram ke Pusat, satu foto `nota.jpg` nominal `50.000` | Tersimpan; stok Pusat B1 bertambah 1000; rincian pembelian tampil dengan toast berhasil              |       |
| PBL-02 | Pembelian langsung ke outlet                      | B1 `500` ke Tostii dan B3 `2` ke Lakuu dalam satu pembelian               | Terbentuk dua kiriman berstatus Diantar (satu per outlet); stok Pusat tidak berubah                  |       |
| PBL-03 | Tanpa foto nota                                   | Simpan tanpa foto                                                         | Pesan "Tambahkan minimal satu foto nota."                                                            |       |
| PBL-04 | Tanpa barang                                      | Simpan tanpa baris barang                                                 | Pesan "Tambahkan minimal satu barang."                                                               |       |
| PBL-05 | Jenis file nota salah                             | Unggah `dokumen.pdf` dan `palsu.jpg`                                      | Pesan "Foto nota harus berupa gambar JPG, PNG, atau WEBP, maksimal 5 MB."                            |       |
| PBL-06 | Foto nota besar diperkecil                        | Unggah foto kamera HP > 5 MB                                              | Diperkecil otomatis di browser lalu tersimpan                                                        |       |
| PBL-07 | Nominal nota kosong / berdesimal                  | Nominal kosong; nominal `50.000,5`                                        | "Isi nominal nota ke-1." / "Rupiah harus bilangan bulat, tanpa koma."                                |       |
| PBL-08 | Jumlah barang tidak sah                           | Jumlah `0`, `-5`, `1.500,5`, B2 (pcs) `1,5`                               | Ditolak dengan pesan per baris                                                                       |       |
| PBL-09 | Barang dobel ke gudang yang sama                  | B1 ke Pusat di dua baris                                                  | Pesan "B1 ke Gudang Pusat tercantum dua kali. Gabungkan jumlahnya."                                  |       |
| PBL-10 | Barang tidak terdaftar di gudang tujuan           | B3 (hanya Lakuu) ke Tostii                                                | Pesan "… belum terdaftar di …. Daftarkan dulu di rincian barang (menu Barang)."                      |       |
| PBL-11 | Tanggal masa depan                                | Tanggal besok                                                             | Pesan "Tanggal tidak boleh lebih dari hari ini."                                                     |       |
| PBL-12 | Cari barang di pilihan                            | Ketik sebagian nama atau kode di kolom barang                             | Pilihan tersaring sesuai ketikan                                                                     |       |
| PBL-13 | Lihat foto nota                                   | Rincian pembelian › buka foto nota                                        | Foto tampil                                                                                          |       |
| PBL-14 | Foto nota tidak bisa dibuka outlet                | Login AO-T, buka `/api/receipts/<id>`                                     | Ditolak (403) "Anda tidak punya akses untuk tindakan ini."                                           |       |
| PBL-15 | Ubah pembelian                                    | Ubah jumlah B1 ke Pusat dari 1000 menjadi 800, tambah satu nota           | Stok Pusat B1 menyesuaikan; perubahan tercatat di log dengan data lama dan baru                      |       |
| PBL-16 | Ubah pembelian membuat stok Pusat minus           | B1 sudah dikirim 900 ke outlet; ubah pembelian B1 menjadi 500             | Ditolak: "Stok Pusat tidak cukup untuk … Tersedia … ."                                               |       |
| PBL-17 | Ubah barang outlet yang sudah diterima            | Kiriman PBL-02 ke Tostii sudah Diterima; ubah jumlah B1 ke Tostii         | Pesan "Barang ke Tostii … sudah diterima outlet, jadi barang dan jumlahnya tidak bisa diubah…"       |       |
| PBL-18 | Kiriman dari pembelian tidak bisa diubah langsung | Buka kiriman hasil PBL-02 di menu Pengiriman, tekan Ubah/Batalkan         | Pesan "Kiriman ini dibuat dari pembelian langsung ke outlet. Ubah atau batalkan lewat pembeliannya." |       |
| PBL-19 | Pembelian di bulan yang sudah diakhiri            | Catat / ubah pembelian bertanggal di bulan tertutup                       | Pesan "Bulan ini sudah ditutup. …"                                                                   |       |

## H. Pengiriman dan surat jalan (Super Admin)

| Kode   | Skenario                                  | Langkah / data uji                                                                    | Hasil yang diharapkan                                                                                                   | Hasil |
| ------ | ----------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----- |
| KRM-01 | Kirim barang ke outlet                    | Stok › Pengiriman › Kirim Barang: tujuan Tostii, B1 `200`, dibawa oleh `budi santoso` | Kiriman berstatus Diantar, nomor `SJ-YYMM-NNNN`; stok Pusat B1 langsung berkurang 200; nama pembawa jadi "Budi Santoso" |       |
| KRM-02 | Stok Pusat tidak cukup                    | Kirim B1 melebihi stok Pusat                                                          | Pesan "Stok Pusat tidak cukup untuk B1. Tersedia … gram."                                                               |       |
| KRM-03 | Stok Pusat minus di tanggal sesudahnya    | Kirim bertanggal H-3 sehingga saldo Pusat minus pada H-1                              | Ditolak dengan pesan stok Pusat tidak cukup                                                                             |       |
| KRM-04 | Nama pembawa kosong / > 80 huruf          | Kosongkan "Dibawa oleh"; isi 81 huruf                                                 | "Isi nama orang yang membawa barang." / "Nama pembawa paling banyak 80 huruf."                                          |       |
| KRM-05 | Barang dobel / jumlah 0                   | B1 di dua baris; jumlah `0`                                                           | "Satu barang cukup ditulis sekali per pengiriman." / "Jumlah di baris 1 harus angka lebih dari 0."                      |       |
| KRM-06 | Tanpa barang / tanpa tujuan               | Simpan tanpa baris barang; tanpa outlet tujuan                                        | "Tambahkan minimal satu barang." / "Pilih outlet tujuan."                                                               |       |
| KRM-07 | Barang tidak terdaftar di outlet tujuan   | Kirim B3 ke Tostii                                                                    | Pesan barang belum terdaftar                                                                                            |       |
| KRM-08 | Ubah kiriman Diantar                      | Ubah jumlah B1 dari 200 menjadi 150                                                   | Stok Pusat dihitung ulang (berkurang 150, bukan 200); tercatat di log                                                   |       |
| KRM-09 | Batalkan kiriman Diantar                  | Batalkan dengan alasan `salah outlet`                                                 | Kiriman hilang dari daftar; stok Pusat kembali seperti semula; isi dan alasan tetap ada di log                          |       |
| KRM-10 | Batalkan tanpa alasan                     | Alasan kosong atau 2 huruf                                                            | Pesan "Tulis alasan pembatalan."                                                                                        |       |
| KRM-11 | Ubah/batalkan kiriman yang sudah Diterima | Pilih kiriman yang sudah Diterima                                                     | Pesan "Kiriman ini sudah diterima outlet, jadi tidak bisa diubah atau dibatalkan…"                                      |       |
| KRM-12 | Cetak surat jalan                         | Rincian kiriman › Cetak surat jalan                                                   | Halaman A4 berisi nomor SJ, barang, jumlah, kotak tanda tangan Dibuat oleh/Pengirim/Penerima, **tanpa harga**           |       |
| KRM-13 | Surat jalan outlet lain                   | Login AO-L, buka `/delivery-notes/<id kiriman ke Tostii>`                             | Tidak bisa dibuka (tidak ditemukan / ditolak)                                                                           |       |
| KRM-14 | Daftar dan saring pengiriman              | Saring per outlet/status, ganti bulan dengan tombol panah dan "Bulan ini"             | Daftar sesuai saringan dan bulan                                                                                        |       |

## I. Penerimaan kiriman (admin outlet) dan selisih (Super Admin)

| Kode   | Skenario                                  | Langkah / data uji                                                                     | Hasil yang diharapkan                                                                                | Hasil |
| ------ | ----------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----- |
| TRM-01 | Kiriman masuk tampil di outlet            | Login AO-T, buka Kiriman Masuk                                                         | Kiriman KRM-01 tampil Menunggu diterima; lonceng notifikasi menampilkannya                           |       |
| TRM-02 | Terima sesuai jumlah                      | Biarkan jumlah diterima = dikirim (sudah terisi), tekan Diterima                       | Status Diterima; stok Tostii B1 bertambah 200; stok Pusat tidak berubah lagi                         |       |
| TRM-03 | Terima kurang dengan alasan               | Dikirim 200, diterima `180`, alasan `tumpah di jalan`                                  | Status Diterima; stok Tostii bertambah 180; selisih 20 muncul di rincian kiriman SA untuk diputuskan |       |
| TRM-04 | Terima kurang tanpa alasan                | Diterima `180`, alasan kosong                                                          | Pesan "Ada barang yang diterima kurang. Tulis alasannya."                                            |       |
| TRM-05 | Terima lebih dari dikirim                 | Diterima `250`                                                                         | Pesan "B1 diterima tidak boleh lebih dari yang dikirim…"                                             |       |
| TRM-06 | Jumlah diterima kosong / tidak sah        | Kosongkan jumlah; isi `abc`                                                            | "Isi jumlah diterima di baris 1." / pesan angka tidak sah                                            |       |
| TRM-07 | Terima dua kali                           | Tekan Diterima di dua tab bersamaan                                                    | Hanya satu yang berhasil; yang lain: "Kiriman ini sudah diterima sebelumnya."                        |       |
| TRM-08 | Kiriman outlet lain                       | Login AO-L, buka `/outlet/shipments/<id kiriman ke Tostii>`                            | Tidak ditemukan                                                                                      |       |
| TRM-09 | Tanda tangan penerima                     | Setelah Diterima, isi nama `siti` dan tanda tangan di kotak                            | Tersimpan sekali; nama tampil "Siti" dan tanda tangan muncul di surat jalan                          |       |
| TRM-10 | Tanda tangan sebelum Diterima / kosong    | Isi tanda tangan saat kiriman masih Diantar; atau simpan tanpa menggambar              | "Tekan Diterima dulu sebelum mengisi tanda tangan." / "Tanda tangani dulu di kotak yang tersedia."   |       |
| TRM-11 | Tanda tangan kedua kali                   | Simpan tanda tangan lagi pada kiriman yang sama                                        | Pesan "Tanda tangan penerima sudah tersimpan sebelumnya."                                            |       |
| TRM-12 | Selisih: Kembali ke Pusat                 | SA buka rincian kiriman TRM-03 › Putuskan › Kembali ke Pusat                           | Stok Pusat B1 bertambah 20 pada tanggal hari keputusan; selisih tidak lagi muncul di notifikasi      |       |
| TRM-13 | Selisih: Catat hilang                     | Pada selisih lain pilih Catat hilang dengan alasan `rusak`                             | Stok tidak berubah; keputusan dan alasan tercatat di log                                             |       |
| TRM-14 | Catat hilang tanpa alasan                 | Catat hilang, alasan kosong                                                            | Pesan "Tulis alasan singkat. Perubahan ini tercatat di log."                                         |       |
| TRM-15 | Selisih diputuskan dua kali               | SA1 dan SA2 memutuskan selisih yang sama bersamaan                                     | Hanya satu berhasil; yang lain: "Selisih barang ini sudah diputuskan."                               |       |
| TRM-16 | Kembali ke Pusat untuk barang bukan Pusat | Selisih dari pembelian langsung untuk B3 (tidak terdaftar di Pusat) › Kembali ke Pusat | Pesan "B3 belum terdaftar di Gudang Pusat… atau catat sebagai hilang."                               |       |

## J. Permintaan stok

| Kode   | Skenario                                   | Langkah / data uji                                                                | Hasil yang diharapkan                                                                                           | Hasil |
| ------ | ------------------------------------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| PMT-01 | Admin outlet membuat permintaan            | AO-T › Permintaan Stok › Buat: B1 `300`, catatan `untuk akhir pekan`              | Permintaan Menunggu dengan nomor `PS-YYMM-NNNN`; stok tidak berubah; muncul di notifikasi SA                    |       |
| PMT-02 | Pilihan barang permintaan                  | Periksa daftar barang di form                                                     | Hanya barang yang terdaftar di Tostii **dan** di Pusat; yang tampil hanya stok Tostii, bukan stok Pusat         |       |
| PMT-03 | Permintaan tanpa barang / jumlah tidak sah | Kirim tanpa baris; jumlah `0` atau `-2`                                           | "Tambahkan minimal satu barang." / "Jumlah di baris 1 harus angka lebih dari 0."                                |       |
| PMT-04 | Barang dobel                               | B1 di dua baris                                                                   | Pesan "Satu barang cukup ditulis sekali per permintaan."                                                        |       |
| PMT-05 | Admin outlet membatalkan permintaan        | Batalkan permintaan Menunggu                                                      | Status Dibatalkan                                                                                               |       |
| PMT-06 | Batalkan permintaan yang sudah diputuskan  | Batalkan permintaan yang sudah Disetujui                                          | Pesan "Permintaan ini sudah diputuskan atau dibatalkan. Muat ulang halaman…"                                    |       |
| PMT-07 | Setujui dan kirim                          | SA › Permintaan Outlet › Setujui dan kirim; kurangi B1 menjadi `250`, isi pembawa | Form kiriman terisi dari permintaan, outlet tujuan terkunci; kiriman Diantar terbentuk dan permintaan Disetujui |       |
| PMT-08 | Setujui melebihi stok Pusat                | Setujui dengan jumlah di atas stok Pusat                                          | Kiriman ditolak (stok Pusat tidak cukup); permintaan tetap Menunggu                                             |       |
| PMT-09 | Tolak permintaan                           | Tolak dengan alasan `stok Pusat habis`                                            | Status Ditolak; alasan tampil di layar AO-T                                                                     |       |
| PMT-10 | Tolak tanpa alasan                         | Alasan kosong atau 2 huruf                                                        | Pesan "Tulis alasan penolakan."                                                                                 |       |
| PMT-11 | Kiriman dari permintaan dibatalkan         | Batalkan kiriman hasil PMT-07                                                     | Permintaan kembali Menunggu                                                                                     |       |
| PMT-12 | Daftar Permintaan Outlet                   | Buka Stok › Permintaan Outlet, saring per outlet                                  | Hanya permintaan Menunggu yang tampil                                                                           |       |
| PMT-13 | Permintaan outlet lain                     | AO-L membuka `/outlet/requests/<id milik Tostii>`                                 | Tidak ditemukan                                                                                                 |       |

## K. Rekap stok harian (admin outlet)

| Kode   | Skenario                                | Langkah / data uji                                                                 | Hasil yang diharapkan                                                                                                      | Hasil |
| ------ | --------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----- |
| RKP-01 | Kirim rekap dengan perubahan            | AO-T › Rekap Stok tanggal H: stok tercatat B1 1000, isi sisa fisik `850`, Kirim    | Terkirim dan terkunci; pemakaian B1 = 150 tercatat; tampil di Pemakaian SA                                                 |       |
| RKP-02 | Kirim tanpa perubahan                   | Tidak mengisi apa pun, tekan Kirim                                                 | Muncul konfirmasi "Anda belum mengubah stok apa pun hari ini. Yakin tidak ada perubahan?"; setelah dikonfirmasi tersimpan  |       |
| RKP-03 | Sisa fisik lebih dari catatan           | Stok tercatat 1000, isi `1100`                                                     | Muncul konfirmasi "Ada sisa di gudang yang lebih banyak dari catatan…"; bila dikonfirmasi, selisih +100 jadi penyesuaian   |       |
| RKP-04 | Rekap kedua di tanggal yang sama        | Kirim rekap lagi untuk tanggal H (oleh AO-T atau akun lain di outlet yang sama)    | Pesan "Laporan stok tanggal ini sudah dikirim oleh … pukul …. Hubungi Super Admin untuk mengoreksi."                       |       |
| RKP-05 | Rekap untuk kemarin (H-1)               | Pilih tanggal Kemarin, kirim rekap                                                 | Tersimpan; di Riwayat Aktivitas tercatat alasan "Isian terlambat (H-1)"                                                    |       |
| RKP-06 | Rekap di luar H dan H-1                 | Kirim untuk H-2 (lewat alamat/form)                                                | Pesan "Laporan hanya bisa dikirim untuk hari ini atau kemarin. Hubungi Super Admin."                                       |       |
| RKP-07 | Ada kiriman yang belum diterima         | Kiriman bertanggal ≤ H masih Diantar, lalu kirim rekap H                           | Pesan "Ada kiriman yang belum diterima. Periksa dan tekan Diterima dulu…"                                                  |       |
| RKP-08 | Jumlah tidak sah                        | Isi `abc`, `-1`, `1.500,5`, `0,1234`, B2 (pcs) `2,5`                               | Ditolak dengan pesan sesuai (harus angka; tidak boleh < 0; tanpa pemisah ribuan; maks. 3 desimal; pcs bulat)               |       |
| RKP-09 | Koma dan titik sebagai desimal          | Isi `0.5` dan `0,5`                                                                | Keduanya terbaca 0,5 dan ditulis ulang "0,5"                                                                               |       |
| RKP-10 | Tandai hari libur                       | Tekan "Hari ini libur" untuk tanggal H tanpa isian                                 | Tanggal H tercatat Libur; tidak muncul sebagai rekap belum dikirim                                                         |       |
| RKP-11 | Libur pada tanggal yang sudah ada isian | Tandai libur setelah rekap tanggal itu terkirim                                    | Pesan "Tanggal ini sudah ada data terisi, jadi tidak bisa ditandai libur."                                                 |       |
| RKP-12 | Kirim rekap pada tanggal libur          | Tanggal H sudah Libur, lalu kirim rekap                                            | Konfirmasi "Tanggal ini ditandai libur. Simpan tetap dan batalkan status libur?"; bila ya, libur batal dan rekap tersimpan |       |
| RKP-13 | Rekap H-1 menghitung ulang sesudahnya   | Rekap H sudah dikirim, lalu kirim rekap H-1                                        | Pemakaian H-1 dan H dihitung ulang berurutan dan angkanya tetap konsisten                                                  |       |
| RKP-14 | Rekap di bulan tertutup                 | Kirim rekap untuk tanggal di bulan yang sudah diakhiri                             | Pesan "Bulan ini sudah ditutup. …"                                                                                         |       |
| RKP-15 | Isian bersamaan                         | Dua perangkat outlet yang sama: satu menandai libur, satu mengirim rekap bersamaan | Hanya satu yang berhasil; yang lain ditolak                                                                                |       |

## L. Koreksi rekap (Super Admin)

| Kode   | Skenario                                 | Langkah / data uji                                                                          | Hasil yang diharapkan                                                                                     | Hasil |
| ------ | ---------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----- |
| KRK-01 | Koreksi rekap yang sudah dikirim         | Stok › Koreksi Rekap › Tostii tanggal H: ubah B1 dari 850 menjadi 870, alasan `salah tulis` | Pemakaian B1 berubah dari 150 menjadi 130; rekap sesudahnya dihitung ulang; tercatat di log dengan alasan |       |
| KRK-02 | Koreksi tanpa alasan                     | Alasan kosong atau 2 huruf                                                                  | Pesan "Tulis alasan koreksi."                                                                             |       |
| KRK-03 | Koreksi rekap yang belum dikirim / libur | Pilih tanggal yang belum dikirim atau libur                                                 | Pesan "Laporan stok tanggal ini belum dikirim, jadi belum ada yang bisa dikoreksi."                       |       |
| KRK-04 | Koreksi tanggal masa depan               | Tanggal besok                                                                               | Pesan "Tanggal tidak boleh lebih dari hari ini."                                                          |       |
| KRK-05 | Koreksi di bulan tertutup                | Tanggal di bulan yang sudah diakhiri                                                        | Pesan "Bulan ini sudah ditutup. …"                                                                        |       |
| KRK-06 | Status laporan tidak berubah             | Setelah KRK-01 lihat Rekap Stok di AO-T                                                     | Laporan tetap tercatat dikirim oleh AO-T; isian outlet tetap terkunci                                     |       |
| KRK-07 | Simpan tanpa perubahan                   | Buka koreksi, tidak mengubah angka, simpan                                                  | Tidak ada perubahan dan tidak ada log baru                                                                |       |
| KRK-08 | Batalkan libur yang salah                | Tanggal Libur di Tostii › Batalkan libur dengan alasan                                      | Status libur hilang; AO-T bisa mengirim rekap tanggal itu (bila H/H-1); tercatat di log                   |       |

## M. Stok Barang, Pemakaian, dan Akhiri bulan (Super Admin)

| Kode   | Skenario                          | Langkah / data uji                                               | Hasil yang diharapkan                                                                                      | Hasil |
| ------ | --------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----- |
| STK-01 | Lihat stok per lokasi             | Stok › Stok Barang, pilih Pusat / Tostii / Lakuu                 | Stok saat ini per barang sesuai jumlah mutasi; status Tersedia / Stok Rendah / Habis                       |       |
| STK-02 | Status stok                       | Barang dengan stok < minimum dan stok 0                          | Masing-masing tampil Stok Rendah dan Habis                                                                 |       |
| STK-03 | Perbandingan 3 hari               | Pilih tampilan Perbandingan                                      | Tampil stok tiga hari terakhir berdampingan                                                                |       |
| STK-04 | Cari dan saring stok              | Cari nama barang, saring kategori/status                         | Daftar tersaring                                                                                           |       |
| STK-05 | Kartu stok per outlet per bulan   | Stok › Pemakaian, outlet Tostii, bulan ini                       | Tiap barang: stok awal + masuk − keluar = stok akhir                                                       |       |
| STK-06 | Telusuri mutasi                   | Buka rincian B1 di Pemakaian, klik tautan dokumen                | Setiap mutasi (stok awal, kiriman masuk, pemakaian, penyesuaian) tampil dan tautan membuka dokumen asalnya |       |
| STK-07 | Akhiri bulan sebelum berakhir     | Tekan Akhiri bulan untuk bulan berjalan sebelum hari terakhirnya | Pesan "Bulan … belum berakhir. Bulan ini bisa diakhiri mulai …"                                            |       |
| STK-08 | Konfirmasi nama bulan salah       | Ketik `oktober` untuk bulan November                             | Pesan "Ketik November 2026 untuk mengakhiri bulan."                                                        |       |
| STK-09 | Urutan bulan                      | Akhiri November padahal Oktober (punya data) belum diakhiri      | Pesan "Akhiri dulu bulan Oktober 2026."                                                                    |       |
| STK-10 | Masih ada kiriman/selisih terbuka | Ada kiriman Diantar atau selisih belum diputuskan di bulan itu   | Pesan "Masih ada … kiriman di bulan … yang belum diterima outlet atau selisihnya belum diputuskan…"        |       |
| STK-11 | Akhiri bulan berhasil             | Semua syarat terpenuhi, ketik nama bulan dengan benar            | Bulan tertutup; tercatat di log "Akhiri bulan"; semua isian bertanggal di bulan itu ditolak                |       |
| STK-12 | Akhiri bulan yang sudah ditutup   | Akhiri bulan yang sama lagi                                      | Pesan "Bulan ini sudah ditutup. …"                                                                         |       |

## N. Ekspor Excel

| Kode   | Skenario                              | Langkah / data uji                                               | Hasil yang diharapkan                                                                          | Hasil |
| ------ | ------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----- |
| EKS-01 | Ekspor rekap pembelian bulanan        | Pembelian › Ekspor, bulan ini                                    | Berkas `rekap-pembelian-YYYY-MM.xlsx`: barang × tanggal 1–31, total, nilai rupiah harga master |       |
| EKS-02 | Ekspor kartu stok                     | Pemakaian › Ekspor, outlet Tostii (semua barang dan satu barang) | Berkas `pemakaian-YYYY-MM.xlsx`, angkanya sama dengan di layar                                 |       |
| EKS-03 | Ekspor stok saat ini                  | Stok Barang › Ekspor, lokasi Pusat                               | Berkas `stok-YYYY-MM-DD.xlsx`, angkanya sama dengan di layar                                   |       |
| EKS-04 | Format isi Excel                      | Buka berkas di Excel                                             | Sel angka berupa angka (bisa dijumlah), huruf Inter                                            |       |
| EKS-05 | Nilai rupiah memakai harga bertanggal | Harga B1 berubah di tengah bulan; ekspor rekap pembelian         | Pembelian sebelum dan sesudah tanggal berlaku memakai harga yang berbeda, dibulatkan per baris |       |
| EKS-06 | Ekspor oleh admin outlet              | Login AO-T, buka `/api/export?type=stock&warehouse=<id>`         | Ditolak (403)                                                                                  |       |
| EKS-07 | Jenis ekspor tidak dikenal            | Buka `/api/export?type=abc`                                      | Pesan "Jenis ekspor tidak dikenal." (400)                                                      |       |

## O. Dashboard, notifikasi, dan Riwayat Aktivitas

| Kode   | Skenario                                | Langkah / data uji                                                                                                           | Hasil yang diharapkan                                                                                                                           | Hasil |
| ------ | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| DSB-01 | Dashboard Super Admin                   | Buka Dashboard SA                                                                                                            | Ringkasan stok rendah/habis per lokasi, tugas yang perlu ditindaklanjuti, dan rekap masuk hari ini sesuai data                                  |       |
| DSB-02 | Lonceng notifikasi Super Admin          | Siapkan: rekap kemarin outlet belum dikirim, permintaan Menunggu, kiriman sebelum H belum diterima, selisih belum diputuskan | Keempat jenis muncul di lonceng; tiap butir membuka halaman terkait; hilang setelah ditindaklanjuti                                             |       |
| DSB-03 | Outlet libur tidak dianggap belum kirim | Tostii menandai H-1 libur                                                                                                    | Tostii tidak muncul sebagai "Rekap stok kemarin belum dikirim"                                                                                  |       |
| DSB-04 | Dashboard admin outlet                  | Buka Dashboard AO-T                                                                                                          | Kartu tugas: kiriman belum diterima, status rekap hari ini/kemarin; tanpa nilai rupiah                                                          |       |
| DSB-05 | Lonceng notifikasi admin outlet         | Ada kiriman Diantar ke Tostii dan rekap kemarin belum dikirim                                                                | Keduanya muncul; hanya milik outlet Tostii                                                                                                      |       |
| LOG-01 | Riwayat Aktivitas Super Admin           | Buka Riwayat Aktivitas setelah skenario-skenario di atas                                                                     | Aksi Buat/Ubah/Hapus tampil sebagai kalimat per hari, dengan data lama, data baru, alasan, pengguna, dan waktu                                  |       |
| LOG-02 | Saring Riwayat Aktivitas                | Saring per jenis data, jenis perubahan, rentang tanggal                                                                      | Daftar sesuai saringan                                                                                                                          |       |
| LOG-03 | Yang tidak dicatat                      | Login, simpan tanpa perubahan, ganti kata sandi sendiri                                                                      | Tidak muncul di Riwayat Aktivitas                                                                                                               |       |
| LOG-04 | Riwayat Aktivitas admin outlet          | Login AO-T, buka Riwayat Aktivitas                                                                                           | Hanya log outlet Tostii (rekap, koreksi, kiriman, permintaan), termasuk yang dibuat SA; tidak ada pembelian, harga, akun, master, maupun rupiah |       |

## P. Tampilan dan kemudahan pakai

| Kode   | Skenario                          | Langkah / data uji                                       | Hasil yang diharapkan                                                               | Hasil |
| ------ | --------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------- | ----- |
| TMP-01 | Tampilan di HP 360 px             | Buka semua halaman utama kedua peran di HP               | Tidak ada isi terpotong atau gulir menyamping yang tidak perlu; tabel tetap terbaca |       |
| TMP-02 | Navigasi bawah admin outlet di HP | Login AO-T di HP                                         | Lima menu tampil langsung di navigasi bawah                                         |       |
| TMP-03 | Sidebar dikecilkan                | Tekan tombol sidebar atau Ctrl+B, lalu muat ulang        | Sidebar mengecil menjadi ikon dan tetap mengecil setelah dimuat ulang               |       |
| TMP-04 | Pagination tabel                  | Ganti 10/25/50 baris dan pindah halaman di Daftar Barang | Jumlah baris dan halaman sesuai pilihan                                             |       |
| TMP-05 | Format angka dan tanggal          | Periksa tampilan rupiah, jumlah, dan tanggal             | "Rp1.570.000", negatif "-Rp75.000", "22 Oktober 2026", "November 2026"              |       |
| TMP-06 | Pesan berhasil dan galat          | Simpan data sah dan tidak sah                            | Berhasil: toast; galat: pesan di dekat formulirnya                                  |       |
| TMP-07 | Halaman tidak ditemukan           | Buka `/super/items/999999` dan alamat acak               | Halaman "tidak ditemukan" yang rapi, ada jalan kembali                              |       |

---

## Q. Rekap hasil pengujian

| Bagian | Fitur                                    | Jumlah skenario | Sesuai | Tidak sesuai |
| ------ | ---------------------------------------- | --------------- | ------ | ------------ |
| B      | Login, sesi, dan kata sandi              | 19              |        |              |
| C      | Akun admin outlet                        | 10              |        |              |
| D      | Kategori                                 | 5               |        |              |
| E      | Barang dan harga                         | 21              |        |              |
| F      | Stok awal                                | 8               |        |              |
| G      | Pembelian                                | 19              |        |              |
| H      | Pengiriman dan surat jalan               | 14              |        |              |
| I      | Penerimaan kiriman dan selisih           | 16              |        |              |
| J      | Permintaan stok                          | 13              |        |              |
| K      | Rekap stok harian                        | 15              |        |              |
| L      | Koreksi rekap                            | 8               |        |              |
| M      | Stok Barang, Pemakaian, Akhiri bulan     | 12              |        |              |
| N      | Ekspor Excel                             | 7               |        |              |
| O      | Dashboard, notifikasi, Riwayat Aktivitas | 9               |        |              |
| P      | Tampilan dan kemudahan pakai             | 7               |        |              |
|        | **Total**                                | **183**         |        |              |
