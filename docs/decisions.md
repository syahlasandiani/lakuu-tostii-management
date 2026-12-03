# Catatan keputusan

Keputusan yang **masih berlaku** di versi skripsi (modul stok), dikelompokkan per topik. Tiap butir
ditulis singkat: keputusan, lalu alasannya setelah tanda "—". Keputusan yang sudah diganti tidak
ditulis lagi. Riwayat lengkapnya (189 keputusan, 11 Okt–27 Nov 2026) ada di git, di versi berkas
ini sebelum 27 Nov 2026.

Tambahkan butir baru di topik yang sesuai setiap ada keputusan yang mengubah cara kerja project,
dan hapus butir yang digantikannya.

## 1. Acuan dan cakupan

- Acuan aturan bisnis dan susunan halaman: Spesifikasi Sistem 21 Okt
  (`docs/Spesifikasi-Sistem-Laku-Kopi-Tosti.pdf`, final 22 Okt). Konvensi teknis tetap milik repo
  ini. — Arahan pemilik.
- Branch `skripsi/modul-stok` hanya memuat modul stok. Modul pemasukan, biaya operasional,
  reimburse, laba rugi, absensi, dan gaji tetap ada di `main`. — Skripsi berfokus pada manajemen
  stok.
- Penyimpangan dari spesifikasi yang disengaja (keputusan pemilik): ejaan Tostii dan Lakuu; istilah
  layar formal dengan huruf kapital di awal kata; satuan tambahan `ml`; seed berisi barang asli
  tanpa transaksi contoh; nama tabel dan alamat halaman berbahasa Inggris; submenu di sidebar,
  bukan tab (5.5); angka tanpa `tabular-nums` (5.5); nama bulan ditulis lengkap (3.1).
- Fitur yang sengaja tidak dibuat: retur outlet ke Pusat, barang rusak, pengajuan barang baru,
  notifikasi tersimpan, impor barang dari Excel, opname bulanan Pusat, dan tinjau penyesuaian. —
  Tidak ada di Spesifikasi 21 Okt atau use case skripsi; retur ditunda karena kelebihan bahan tetap
  disimpan di outlet. Permintaan barang dari outlet dibuat sejak 28 Nov (bagian 6).

## 2. Teknologi dan konvensi

- Next.js (App Router), TypeScript, PostgreSQL dengan Prisma, npm. — Desimal tepat, transaksi, dan
  batasan CHECK di database.
- Nama tabel, kolom, kode, dan alamat halaman berbahasa Inggris (snake_case, tabel jamak); semua
  teks untuk pengguna berbahasa Indonesia. — Konsisten dengan pustaka; pengguna berbahasa
  Indonesia.
- Wilayah halaman: `/super/...` untuk Super Admin dan `/outlet/...` untuk admin outlet. Setiap
  halaman dan aksi tetap memeriksa peran di server.
- Nama route: satu jenis data memakai nama yang sama di kedua wilayah (`dashboard`, `counts`,
  `shipments`, `requests`, `audit`), kumpulan data berbentuk jamak, halaman Super Admin bersarang
  mengikuti submenu sidebar (`/super/stock/...`) sedangkan menu outlet datar. Halaman bersama di
  luar wilayah: `/login`, `/change-password`, `/delivery-notes/[id]`. Alamat lama dialihkan di
  `next.config.ts`. — Disamakan 28 Nov (`/outlet/home`, `/outlet/count`, `/super/stock/correction`,
  `/surat-jalan`).
- Database lokal lewat Docker (`docker compose up -d`), project `manajemen-stok-lakuu-tostii`
  dengan volume data lama `manajemen-lakuu-tostii_pgdata`. Database: `manajemen-stok-lakuu-tostii`
  dan uji `manajemen-stok-lakuu-tostii-test`.
- Satu migrasi `20261127120000_init` berisi bentuk akhir tabel ditambah bagian manual (CHECK,
  indeks parsial, trigger) yang tidak bisa ditulis di skema Prisma. — Digabung 27 Nov; strukturnya
  sudah dibandingkan sama persis dengan database pengembangan.
- Koneksi database selalu memakai zona sesi UTC. — Adapter Prisma menyimpan waktu 7 jam terlalu
  awal bila zona sesi Asia/Jakarta.
- Pengujian: Vitest (aturan dan database) dan Playwright (laptop dan HP 360 px) di database uji
  terpisah. Tes integrasi dibatalkan di akhir transaksi; tes browser membuat outlet uji baru setiap
  jalan dan memakai akun outlet uji untuk tes login gagal. — Data pengembangan tidak tersentuh;
  rekap hanya bisa dikirim sekali per hari.

## 3. Akun dan akses

- Peran: Super Admin (pemilik, mengelola Gudang Pusat dan semua data) dan admin outlet (satu akun
  per outlet, `users.warehouse_id` wajib untuk admin outlet dan kosong untuk Super Admin, dijaga
  CHECK dan trigger). Akun dikelola di menu Akun.
- Login dengan sesi buatan sendiri di database (hash token), kata sandi argon2id. Menonaktifkan
  akun langsung menghapus semua sesinya. — Akses harus langsung hilang.
- Kata sandi sementara 12 karakter dibuat server, ditampilkan sekali, wajib diganti saat masuk
  pertama, dan tidak pernah masuk log. Akun dari seed juga wajib ganti (kecuali database uji).
  Ganti kata sandi memutus sesi lain. Kata sandi Super Admin tidak bisa direset siapa pun
  (`SUPER_ADMIN_RESET`).
- Login ditolak setelah 5 kali gagal per email dan IP dalam 15 menit (`login_attempts`).
- Harga tidak pernah dikirim ke browser admin outlet: data outlet dibentuk di `src/server/dto`
  dengan daftar kolom tetap, dijaga tes.
- Foto nota hanya dialirkan lewat `/api/receipts/[id]` yang memeriksa peran Super Admin.

## 4. Gudang dan barang

- Tiga gudang: Pusat, Tostii, Lakuu. Satu usaha satu outlet (indeks unik parsial); hanya satu
  Pusat. — Keputusan pemilik 21–22 Okt.
- Satu satuan per barang tanpa kemasan: liter, ml, kg, gram, pcs, pack. Satuan terkunci setelah
  barang punya mutasi. Barang pcs menolak jumlah pecahan.
- Seed berisi 128 barang asli (`prisma/data/items.ts`) dengan daftar gudangnya, nama sudah
  dirapikan pemilik. Barang contoh hanya untuk pengujian (`SEED_DEMO_ITEMS=true`).
- Kode barang maks. 30 karakter (huruf, angka, titik, strip, garis bawah), huruf besar, unik tanpa
  membedakan huruf besar-kecil.
- Tambah barang di halaman `/super/items/new` dengan sakelar gudang (bawaan semua). Rincian barang
  berisi data, harga bertanggal, stok dan stok minimum per gudang, Ubah, Hapus.
- Hapus barang: permanen bila belum punya riwayat; selain itu dinonaktifkan dan disembunyikan.
- Kategori: tambah dan ubah nama, tanpa hapus; nama unik tanpa membedakan huruf besar-kecil.
- Harga per satuan dengan tanggal berlaku; harga baru = baris baru. Harga awal barang baru
  opsional. — Laporan lama tidak berubah saat harga berubah.

## 5. Pembelian

- Hanya Super Admin yang mencatat pembelian, tanpa persetujuan, dengan minimal satu foto nota
  (JPG/PNG/WEBP, jenis dibaca dari isi file, diperkecil di browser ke 1600 px, batas Server Action
  15 MB). Foto disimpan di server, folder `storage/receipts/<bulan>/` (tidak masuk git), dan hanya
  dibuka Super Admin lewat server. Database hanya menyimpan ID dan nama file. — Google Drive tidak
  dipakai (keputusan 28 Nov 2026).
- Setiap barang pembelian punya gudang tujuan. Barang untuk Pusat langsung menambah stok Pusat.
  Barang untuk outlet dibuatkan satu kiriman per outlet berstatus Diantar yang tidak melewati stok
  Pusat, dan hanya bisa diubah atau dibatalkan lewat pembeliannya. — Semua barang yang masuk outlet
  melewati pemeriksaan yang sama.
- Pembelian menolak barang dobel ke gudang yang sama dan foto nota yang sudah dipakai. Mengubah
  pembelian memeriksa stok Pusat. Sesudah kiriman outlet diterima, barang dan jumlah untuk outlet
  itu terkunci (`PURCHASE_ITEMS_RECEIVED`).
- Pilihan barang di Catat Pembelian dan Kirim Barang bisa dicari dengan nama atau kode
  (`ItemCombobox`).

## 6. Pengiriman dan penerimaan

- Kirim Barang adalah halaman sendiri, bukan modal. Satu barang hanya sekali per pengiriman. Kolom
  wajib "Dibawa oleh" (`carrier_name`).
- Kiriman dicatat berstatus **Diantar**, dan stok Pusat langsung berkurang sebesar jumlah dikirim
  (mutasi `shipment_out` bertanggal kirim). Selama di jalan, barang tidak tercatat di gudang mana
  pun. — Keputusan 28 Nov 2026: angka stok Pusat sama dengan isi rak, tanpa perhitungan "barang
  dipesan".
- Pengiriman ditolak bila membuat stok Pusat negatif pada tanggal mana pun sejak tanggal kirim;
  pasangan gudang-barang dikunci (`pg_advisory_xact_lock`) dalam urutan tetap. Pesan: "Stok Pusat
  tidak cukup untuk {barang}. Tersedia {jumlah} {satuan}."
- Admin outlet memeriksa kiriman di menu Kiriman Masuk, mengisi jumlah diterima (terisi sama dengan
  dikirim, tidak boleh lebih), lalu menekan **Diterima**. Baru saat itu stok outlet bertambah
  sebesar jumlah diterima (bertanggal kirim, atau hari berikutnya yang rekapnya belum dikirim);
  stok Pusat tidak berubah lagi. — Masukan dosen: stok outlet bertambah setelah penerima
  mengonfirmasi.
- Barang yang kurang wajib beralasan. Super Admin memutuskan selisih per barang, dengan aturan yang
  sama untuk kiriman dari Pusat maupun dari pembelian: **Kembali ke Pusat** (stok Pusat bertambah
  sebesar selisih pada hari keputusan) atau **Catat hilang** (alasan wajib; stok tidak berubah
  karena barang sudah keluar dari Pusat, hanya tercatat di log).
- Hanya kiriman Diantar yang bisa diubah atau dibatalkan. Mengubah membuat ulang mutasi keluar
  Pusat; membatalkan menghapus kiriman beserta mutasinya, jadi stok Pusat kembali seperti semula.
  Isinya tetap di log beserta alasan. Setelah Diterima, kiriman terkunci (`SHIPMENT_RECEIVED`).
- Rekap stok ditolak selama ada kiriman bertanggal sampai hari rekap yang belum diterima
  (`SHIPMENT_PENDING`). Bulan tidak bisa diakhiri selama ada kiriman belum diterima atau selisih
  belum diputuskan.
- Surat jalan `/delivery-notes/[id]`: nomor `SJ-YYMM-NNNN` dari id kiriman, A4 tanpa harga, kotak tanda
  tangan Dibuat oleh, Pengirim, Penerima; bisa dibuka Super Admin dan admin outlet tujuan. Setelah
  diterima, admin outlet mengisi nama dan tanda tangan penerima (digambar di layar) sekali saja.
  — Masukan dosen: perpindahan barang perlu dokumen pengawal.
- **Permintaan stok** (`stock_requests`, nomor `PS-YYMM-NNNN`): admin outlet meminta barang yang
  terdaftar di outletnya dan di Pusat, dengan catatan opsional; stok Pusat tidak ditampilkan ke
  outlet, hanya stok outletnya sendiri. Status Menunggu, Disetujui, Ditolak, Dibatalkan. Selama
  Menunggu, admin outlet boleh membatalkan. Super Admin **Setujui dan kirim** membuka form kiriman
  yang terisi barang dan jumlah permintaan, outlet tujuan terkunci; jumlah boleh dikurangi dan
  barang boleh dibuang, lalu kiriman Diantar terbentuk dan permintaan tercatat Disetujui dalam satu
  transaksi. **Tolak** wajib beralasan dan alasannya tampil di layar outlet. Bila kiriman dari
  permintaan dibatalkan, permintaannya kembali Menunggu. Permintaan tidak mengubah stok; stok
  berpindah lewat kirimannya saat Diterima. Halaman Permintaan Outlet hanya mendaftar yang Menunggu (saring per outlet); yang sudah
  diputuskan dilihat lewat Pengiriman atau Riwayat Aktivitas. — Transkrip client: admin cabang bisa meminta stok
  dengan persetujuan Super Admin, atau Super Admin mengirim langsung.

## 7. Rekap stok harian dan perhitungan

- Buku mutasi (`stock_movements`) adalah satu-satunya sumber stok: stok = jumlah semua mutasi
  barang di gudang itu sampai suatu tanggal. Tepat satu kolom asal per mutasi, dan tanda jumlah
  serta kolom asal cocok dengan jenisnya (CHECK).
- Admin outlet mengirim Rekap Stok sekali per tanggal, hanya untuk barang yang berubah, lalu
  terkunci. Boleh untuk hari ini atau kemarin (kemarin dicatat di log dengan alasan "Isian
  terlambat (H-1)"). Tanpa isian, muncul konfirmasi "tidak ada perubahan". Satu kunci per outlet
  untuk isian harian.
- Hari libur ditandai admin outlet (hari ini atau kemarin). Mengirim rekap pada tanggal libur
  meminta konfirmasi lalu membatalkan status libur (tercatat di log).
- Super Admin tidak mengisi rekap. Ia hanya mengoreksi laporan yang sudah dikirim (Stok › Koreksi
  Rekap; `COUNT_NOT_SENT` bila belum dikirim atau libur), dengan alasan wajib, dan bisa membatalkan
  libur yang salah. Koreksi tidak mengubah status laporan outlet. — Keputusan pemilik 21 Nov.
- Hitung ulang: setiap perubahan bertanggal mundur menghitung ulang semua hitung fisik pada atau
  sesudah tanggal itu secara berurutan. Rekap harian: kurang = pemakaian, lebih = penyesuaian.
  Stok awal: lebih = stok awal, kurang = penyesuaian.
- Penyesuaian tidak perlu ditinjau; tetap dicatat sebagai mutasi dan tampil di Pemakaian. Salah
  hitung dibetulkan lewat Koreksi Rekap.
- Stok awal disimpan sebagai hitung fisik jenis `opening` dengan mutasi `opening_stock`, sekali per
  gudang yang belum punya riwayat. Semua barang terdaftar diisi; kolom kosong dihitung 0. Isian
  disimpan sementara di browser dan ada peringatan sebelum meninggalkan halaman.

## 8. Laporan, periode, dan riwayat

- Stok › Stok Barang: stok saat ini per lokasi dan tampilan Perbandingan 3 hari. Status stok:
  Tersedia, Stok Rendah (di bawah minimum), Habis; "Belum diatur" sebelum stok awal diisi.
- Stok › Pemakaian (`/super/stock/usage`): kartu stok per outlet per bulan (stok awal, masuk,
  keluar, stok akhir), dengan rincian setiap mutasi per barang dan tautan ke dokumen asalnya.
  Tombol Akhiri bulan ada di sini. — Masukan dosen: pergerakan setiap barang harus bisa ditelusuri.
- Akhiri bulan: mulai hari terakhir bulan (WIB), berurutan sejak bulan pertama yang punya data,
  konfirmasi dengan mengetik nama bulan, tidak bisa dibatalkan, dan mengunci data stok bulan itu.
- Ekspor Excel (ExcelJS, sel angka, huruf Inter), hanya Super Admin: rekap pembelian bulanan (barang
  × tanggal 1–31, total, nilai harga master), kartu stok, dan stok saat ini.
- Nilai rupiah memakai harga master pada tanggalnya, dibulatkan setengah ke atas per baris.
- Riwayat Aktivitas (`/super/audit`): aksi Buat, Ubah, Hapus dengan data lama, data baru, alasan,
  pengguna, dan waktu; ditulis sebagai kalimat dan dikelompokkan per hari. Login tidak dicatat;
  simpan tanpa perubahan tidak menulis log; ganti kata sandi sendiri tidak ditampilkan.
- Riwayat Aktivitas admin outlet (`/outlet/audit`): log yang menyangkut outletnya saja (kolom
  `audit_logs.warehouse_id`), oleh siapa pun termasuk Super Admin, dan hanya rekap stok, koreksi
  rekap, kiriman, dan permintaan stok. Pembelian, harga, akun, dan data master tidak ikut, jadi
  tidak ada nilai rupiah. Log lama diberi outlet saat migrasi `20261128090000_permintaan_stok`.
- Lonceng notifikasi Super Admin (`getAttentionItems`) berisi hal yang perlu ditindaklanjuti:
  rekap yang belum dikirim, permintaan stok yang menunggu, kiriman lama yang belum diterima, dan
  selisih belum diputuskan.

## 9. Angka dan format

- Kolom jumlah membaca titik dan koma sebagai desimal (satu pemisah, maks. 3 desimal, maks. 11
  digit). Kolom harga: titik ribuan, koma desimal maks. 2. Rupiah bulat maks. 16 digit. Angka
  dikirim ke server sebagai teks desimal. — Spesifikasi 3.2; mencegah "37.000" terbaca 37.
- Tampilan: "Rp1.570.000", negatif "-Rp75.000", tanggal "22 Oktober 2026", bulan "Oktober 2026".

## 10. Tampilan

- Gaya: marun #5d010c, krem #fefcef, cokelat latte #f3ebe1 untuk penanda lembut, huruf Inter di
  semua tempat (termasuk dropdown Radix buatan sendiri, toast, dan Excel). Arah tenang dan premium
  khas iOS, bukan efek kaca. — Keputusan pemilik; referensi UI Fixoria.
- Kartu bergaris tepi tipis tanpa bayangan (bayangan hanya untuk dialog, menu tarik-turun, laci HP,
  dan bilah yang menempel); `--radius` 8 px. Sidebar marun dengan menu aktif putih, bisa dikecilkan
  sampai ikon (Ctrl+B, disimpan di localStorage, dibaca sebelum halaman tampil).
- Menu Super Admin: Dashboard, Stok (Stok Barang, Koreksi Rekap, Pemakaian, Pembelian, Pengiriman,
  Permintaan Outlet), Barang (Daftar Barang, Kategori), Akun, Riwayat Aktivitas. Menu admin outlet
  dikelompokkan sama: Operasional Harian (Dashboard, Kiriman Masuk, Rekap Stok, Permintaan Stok) dan
  Pengawasan (Riwayat Aktivitas); di HP kelimanya tampil langsung di navigasi bawah. Kedua dashboard
  berjudul "Dashboard", dan kedua peran punya lonceng notifikasi (admin outlet: kiriman yang belum
  diterima dan rekap kemarin yang belum dikirim).
- Pola bersama: kontrol segmen untuk pilihan lokasi dan tampilan, pencarian dan saringan di dalam
  kartu tabel, status berupa pil bertitik (`StatusBadge`), tabel berangka rata kanan, kaki tabel
  dengan pilihan 10/25/50 baris, pemilih bulan berupa tombol panah dan "Bulan ini" di kepala
  halaman, saringan langsung berlaku tanpa tombol Terapkan.
- Pesan berhasil memakai toast (sonner); pesan galat di dekat formulirnya. Teks penjelasan dibuat
  seminimal mungkin. — Tidak terlihat seperti buatan AI.
- Gerak seperlunya: fade 150 ms saat pindah menu utama, tombol mengecil 0,97 saat ditekan, durasi
  ≤ 300 ms, centang memantul sekali saat selesai.

## 11. Asumsi yang menunggu konfirmasi client

- Harga barang Lakuu diambil dari kolom HARGA spreadsheet per satuan hitung, berlaku sejak 1 Jan
  2026; barang Tostii dan Pusat belum berharga; stok minimum semua 0.
- Satuan mengikuti kolom SATUAN di form: pcs untuk barang utuh, pack untuk yang terpakai sebagian;
  minyak goreng per liter; Sunlight dan Cling per pack.
- Bahan Tostii yang datang per pack tetapi dihitung outlet per gram (crumble, selai) memakai satuan
  outlet; matcha Lakuu (per takaran) dan matcha Tostii (per gram) dicatat sebagai dua barang.

## 12. Perubahan terbaru

| Tanggal    | Keputusan                                                                                                                                                                                                                                                                        |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-28 | Permintaan stok dari admin outlet (setujui lewat kiriman, boleh ubah jumlah; tolak beralasan) dan Riwayat Aktivitas admin outlet. Migrasi `20261128090000_permintaan_stok`.                                                                                                      |
| 2026-11-27 | Project dibersihkan: empat migrasi digabung jadi `20261127120000_init`; database demo, UAT, dan volume Docker lama dihapus; database uji dikosongkan; foto nota uji yang tidak dipakai dan cache build dihapus; berkas ini diringkas dari 280 KB menjadi keputusan yang berlaku. |
