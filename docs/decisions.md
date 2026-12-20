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
- Data outlet dibentuk di `src/server/dto` dengan daftar kolom tetap, jadi hanya kolom yang memang
  untuk outlet yang dikirim ke browser admin outlet.
- Foto nota hanya dialirkan lewat `/api/receipts/[id]` yang memeriksa peran Super Admin.

## 4. Gudang dan barang

- Tiga gudang: Pusat, Tostii, Lakuu. Satu usaha satu outlet (indeks unik parsial); hanya satu
  Pusat. — Keputusan pemilik 21–22 Okt.
- Satu satuan per barang tanpa kemasan: liter, ml, kg, gram, pcs, pack. Satuan terkunci setelah
  barang punya mutasi. Barang pcs menolak jumlah pecahan.
- Seed berisi 126 barang asli (`prisma/data/items.ts`) dengan daftar gudangnya, nama sudah
  dirapikan pemilik. Matcha Lakuu dan Tostii satu barang per gram (client, 6 Des 2026): BHN-115
  "Matcha Powder (Porsi)" digantikan BHN-205 "Bubuk Matcha", BHN-119 "Matcha Strawberry 500 Gram"
  digantikan BHN-207 "Matcha Strawberry" (1 pack = 500 gram). Migrasi
  `20261206090000_gabung_matcha` mendaftarkan barang pengganti di Lakuu dan menonaktifkan barang
  lama; stok lama tidak dipindahkan karena satuannya beda (catat ulang lewat opname bila ada). Barang contoh hanya untuk pengujian (`SEED_DEMO_ITEMS=true`).
- Kode barang maks. 30 karakter (huruf, angka, titik, strip, garis bawah), huruf besar, unik tanpa
  membedakan huruf besar-kecil.
- Tambah barang di halaman `/super/items/new` dengan sakelar gudang (bawaan semua). Rincian barang
  berisi data, riwayat pembelian, stok dan stok minimum per gudang, Ubah, Hapus.
- Hapus barang: permanen bila belum punya riwayat; selain itu dinonaktifkan dan disembunyikan.
- Kategori: tambah dan ubah nama, tanpa hapus; nama unik tanpa membedakan huruf besar-kecil.
- Delapan kategori bawaan dari riset gudang FNB (keputusan 3 Des 2026, menggantikan Bahan,
  Kemasan, Kebersihan, Alat Tulis, Operasional): Bahan Baku Segar, Bahan Kering, Bumbu dan
  Penyedap, Bahan Olahan, Bahan Minuman, Kemasan, Barang Habis Pakai, Perlengkapan. Barang dipindah
  oleh migrasi `20261203170000_kategori_barang_fnb` menurut kodenya; pemetaan per barang adalah
  ASUMSI dari nama barang dan bisa diubah di menu Barang.
- **Target stok** per barang per lokasi (`warehouse_items.target_stock`, boleh kosong, tidak boleh
  di bawah stok minimum): hanya untuk outlet, berarti stok yang diinginkan (Pusat cukup stok
  minimum sejak Daftar Belanja dihapus 6 Des 2026). Diatur bersama stok minimum di rincian barang. — Min-max praktik gudang umum
  (keputusan 3 Des 2026).
- **Saran stok minimum dan target outlet** (6 Des 2026, `src/lib/stock-suggestion.ts`; client
  menyerahkan ke praktik umum): konsep par level F&B. Rata-rata pemakaian harian 14 hari terakhir
  (hanya hari rekap, minimal 7 hari rekap); minimum = 1 hari pemakaian (cadangan), target = 4 hari
  (3 hari siklus kirim + 1 hari cadangan), dibulatkan ke atas (pcs/gram/ml bulat; kg/liter/pack 1
  desimal). Tampil di jendela "Atur gudang, minimum, dan target" dengan tombol "Pakai saran"; Super
  Admin tetap menentukan. Tanpa saran untuk Pusat (tidak ada pemakaian harian).
- **Wajib tanggal kedaluwarsa** per barang (`items.requires_expiry`, 6 Des 2026; client bertanya
  apakah perlu wajib): hanya barang mudah basi, bukan semua barang (cup, tisu, gula tidak perlu, dan
  kewajiban untuk semua barang membuat isian asal-asalan). Bawaan: kategori Bahan Baku Segar dan
  Bahan Olahan (migrasi `20261206094803_wajib_kedaluwarsa`, seed, dan form Tambah barang mengikuti
  kategori); bisa diubah per barang lewat sakelar di form barang. Pembelian barang bertanda ditolak
  tanpa tanggal kedaluwarsa (form menulis "Kedaluwarsa (wajib)").
- **Fitur yang dihapus** (6 Des 2026, permintaan user: fitur tumpang tindih, cukup memoles yang
  dibutuhkan): Daftar Belanja (tumpang tindih dengan Stok Barang › Pusat › Stok Rendah; notifikasi
  "barang Pusat perlu dibeli" kini membuka halaman itu), tampilan Tidak bergerak di Stok, pilihan
  Pemakaian Mingguan, dan ringkasan rata-rata waktu pengiriman.
- **Tanpa harga dan nilai rupiah** (17 Des 2026, keputusan user setelah bimbingan: fokus sistem
  adalah stok, bukan keuangan; nilai uang, harga barang, dan perubahan harga tidak relevan). Dihapus
  seluruhnya: harga master dan riwayatnya (`item_prices`), harga total per baris pembelian, nominal
  nota, harga rata-rata tertimbang dan nilai persediaan, nilai kiriman dan barang terbuang, ringkasan
  nilai di Pemakaian, peringatan kenaikan harga, serta kolom harga/nilai di Excel. Foto nota, tempat
  beli, dan tanggal kedaluwarsa tetap. Migrasi `20261217120000_hapus_harga` juga menghapus log
  pengaturan harga dan membuang harga dari log pembelian. — Menggantikan keputusan Tahap 2 #7–#9
  (5 Des 2026).

## 5. Pembelian

- Hanya Super Admin yang mencatat pembelian, tanpa persetujuan, dengan minimal satu foto nota
  (JPG/PNG/WEBP, jenis dibaca dari isi file, diperkecil di browser ke 1600 px, batas Server Action
  15 MB). Foto disimpan di server, folder `storage/receipts/<bulan>/` (tidak masuk git), dan hanya
  dibuka Super Admin lewat server. Database hanya menyimpan ID dan nama file. — Google Drive tidak
  dipakai (keputusan 28 Nov 2026).
- Setiap barang pembelian punya gudang tujuan. Barang untuk Pusat langsung menambah stok Pusat.
  Barang untuk outlet dibuatkan satu kiriman per outlet berstatus Diantar yang tidak melewati stok
  Pusat, dan hanya bisa diubah atau dibatalkan lewat pembeliannya. Mengubah pembelian memakai ulang
  kiriman yang masih Diantar (nomor SJ tetap); outlet yang dihapus dari pembelian kirimannya menjadi
  Dibatalkan dengan isi lama tetap tercatat. — Semua barang yang masuk outlet melewati pemeriksaan
  yang sama.
- Pembelian menolak barang dobel ke gudang yang sama dan foto nota yang sudah dipakai. Mengubah
  pembelian memeriksa stok Pusat. Sesudah kiriman outlet diterima, barang dan jumlah untuk outlet
  itu terkunci (`PURCHASE_ITEMS_RECEIVED`).
- Pilihan barang di Catat Pembelian dan Kirim Barang bisa dicari dengan nama atau kode
  (`ItemCombobox`).
- **Tempat beli** per baris, teks bebas 1–80 karakter, boleh kosong; tanpa tabel pemasok. —
  Pemasok Lakuu/Tostii tidak tetap (permintaan user 5 Des 2026). Nama yang pernah dipakai muncul
  sebagai saran (`<datalist>`), nama baru tetap diterima. Spasi dirapikan, dan nama yang sama
  dengan huruf besar-kecil berbeda disamakan dengan penulisan terakhir supaya riwayat tidak
  terpecah. Baris baru menyalin tempat beli baris sebelumnya.
- Tempat beli dan tanggal kedaluwarsa barang outlet yang sudah diterima masih bisa dibetulkan (tidak
  mengubah stok); jumlahnya tetap terkunci.
- **Kedaluwarsa versi ringan** (Tahap 2 #10, keputusan user 5 Des 2026; `src/server/services/expiry.ts`,
  batas di `src/lib/expiry.ts`): tanggal kedaluwarsa per baris pembelian (wajib untuk barang
  bertanda "wajib tanggal kedaluwarsa", opsional untuk yang lain), tidak boleh sebelum tanggal
  belanja. Tanpa pelacakan batch: stok gabungan semua lokasi dibagi ke pembelian
  mulai dari yang terbaru (FIFO; pembelian tanpa tanggal ikut menghabiskan jatah). Pembelian lama
  yang masih kebagian dengan kedaluwarsa ≤ H-7 menjadi notifikasi Super Admin ("±n kedaluwarsa …",
  lokasi stok sekarang); H-3 dan yang sudah lewat ditandai merah. Yang sudah lewat diingatkan
  selama sisanya dianggap ada (paling lama 30 hari), dengan saran mencatat waste Kedaluwarsa; tidak
  ada waste otomatis. Peringatan hilang sendiri saat stok turun. — FIFO gabungan karena barang satu
  belanjaan tersebar ke beberapa lokasi dan batch penuh di luar cakupan TA; admin outlet tidak
  melihat peringatan karena lokasinya tidak bisa dipastikan.
- Rincian barang menampilkan **Riwayat pembelian** (20 terakhir: tanggal, tempat beli, gudang
  tujuan, jumlah, kedaluwarsa) yang terbentuk otomatis dari pembelian.

## 6. Pengiriman dan penerimaan

- Tampilan status permintaan (keputusan 12 Des 2026): permintaan yang sudah Disetujui menampilkan
  status kirimannya (**Disiapkan** abu → **Dikirim** kuning → **Diterima** hijau), supaya hijau
  baru muncul saat barang sampai di outlet. Status di database tetap `approved`.
- Kirim Barang adalah halaman sendiri, bukan modal. Satu barang hanya sekali per pengiriman. Kolom
  wajib "Dibawa oleh" (`carrier_name`).
- Alur status mengikuti riset gudang (keputusan 3 Des 2026): permintaan **Diminta → Disetujui**,
  kiriman **Disiapkan → Dikirim → Diterima** (atau **Dibatalkan**). Kiriman dari Pusat dicatat
  berstatus Disiapkan, dan stok Pusat langsung berkurang sebesar jumlah dikirim (mutasi
  `shipment_out` bertanggal kirim) karena barang sudah disisihkan. Selama Disiapkan isinya boleh
  diubah. Super Admin menekan **Kirim** saat barang berangkat (nama pengantar boleh dilengkapi):
  status Dikirim, waktu dan pengirim tercatat (`shipped_at`, `shipped_by_id`), isi terkunci dan
  hanya bisa dibatalkan (`SHIPMENT_SENT`). Outlet baru bisa menekan Diterima setelah Dikirim
  (`SHIPMENT_NOT_SENT`). Kiriman dari pembelian langsung berstatus Dikirim. Kiriman lama dianggap
  dikirim saat dicatat. — Keputusan 28 Nov 2026: angka stok Pusat sama dengan isi rak, tanpa
  perhitungan "barang dipesan"; pilihan user 3 Des 2026: stok berkurang saat Disiapkan.
- Kiriman yang masih Disiapkan tidak menahan rekap stok outlet (barangnya belum berangkat), tetapi
  menahan Akhiri bulan, dan muncul di lonceng Super Admin bila tanggal kirimnya sudah lewat.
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
  Pusat. Membatalkan **tidak menghapus** surat jalan: status menjadi Dibatalkan beserta siapa,
  kapan, dan alasan (wajib); barangnya tetap tercatat, hanya mutasinya yang dihapus sehingga stok
  Pusat kembali seperti semula. Surat jalan yang dibatalkan tetap bisa dibuka dan dicetak dengan
  tanda DIBATALKAN, dan tampil di riwayat Kiriman Masuk outlet beserta alasannya. Setelah Diterima
  atau Dibatalkan, kiriman terkunci (`SHIPMENT_RECEIVED`, `SHIPMENT_CANCELLED`). — Praktik gudang
  umum: dokumen bernomor tidak boleh hilang (keputusan 3 Des 2026; sebelumnya dihapus).
- Rekap stok ditolak selama ada kiriman bertanggal sampai hari rekap yang belum diterima
  (`SHIPMENT_PENDING`). Bulan tidak bisa diakhiri selama ada kiriman belum diterima atau selisih
  belum diputuskan.
- Surat jalan `/delivery-notes/[id]`: nomor `SJ-YYMM-NNNN` dari id kiriman, A4, kotak tanda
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

- **Pemakaian tidak wajar** (Tahap 3 #11, 5 Des 2026; aturan di `src/lib/usage-alert.ts`, rata-rata
  di `src/server/services/usage-stats.ts`): saat admin outlet mengirim Cek Stok, pemakaian (catatan
  − sisa fisik) dibandingkan dengan rata-rata pemakaian harian barang itu di outlet itu selama 7
  hari sebelumnya. Hari yang dihitung = hari dengan rekap terkirim (libur tidak; hari tanpa pemakaian
  = 0), minimal 3 hari. Lebih dari 2× rata-rata → muncul di jendela konfirmasi bersama "Selisih
  terdeteksi" (judul "Pemakaian tidak biasa" bila hanya ini), tetap bisa dikirim. Rekap yang tetap
  dikirim menjadi notifikasi Super Admin selama 3 hari, menuju Koreksi Rekap. Pemakaian yang lebih sedikit tidak diperingatkan (sudah ditangkap peringatan stok lebih).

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
- **Opname Gudang Pusat** (Stok › Opname Pusat, `/super/stock/stocktake`): Super Admin menghitung
  fisik stok Pusat, boleh sebagian barang (yang tidak diisi tidak ikut dihitung). Disimpan sebagai
  hitung fisik jenis `stocktake`, satu per tanggal, hanya untuk Pusat (trigger di database), dan
  hanya setelah stok awal Pusat tercatat. Hasilnya **sisa di akhir hari**: barang masuk dan keluar
  tanggal itu dianggap sudah terjadi. Selisih lebih atau kurang menjadi mutasi `adjustment` (Pusat
  tidak punya pemakaian). Catatan wajib bila ada selisih; tanpa persetujuan. — Praktik gudang umum:
  stok perpetual tetap dicocokkan berkala dengan fisik (keputusan 3 Des 2026).
- Setelah opname tanggal D tersimpan, pembelian ke Pusat, kiriman dari Pusat (buat, ubah, batal),
  dan selisih "Kembali ke Pusat" bertanggal D ditolak (`STOCKTAKE_DAY_LOCKED`), karena tidak bisa
  diketahui apakah barangnya sudah ikut terhitung. Tanggal sebelum D tetap boleh dan terserap oleh
  hasil opname. — Pilihan user 3 Des 2026: akhir hari, bukan awal hari.
- Opname bertanggal mundur ditolak bila membuat stok Pusat minus pada tanggal sesudahnya
  (`STOCKTAKE_NEGATIVE`). Salah hitung dibetulkan lewat koreksi beralasan di halaman yang sama
  (memakai koreksi rekap, jenis `stocktake`).

- **Waste** (keputusan 3 Des 2026): barang terbuang dicatat per kejadian dengan kategori
  Kedaluwarsa, Rusak, Tumpah, Salah produksi, Tester, Makan karyawan (`waste_records`). Satu catatan
  = satu mutasi `waste` (keluar) bertanggal kejadian; rekap malam menghitung pemakaian dari
  "seharusnya ada" yang sudah dikurangi waste, jadi waste tidak tercampur pemakaian. Jumlah tidak
  boleh melebihi stok tercatat pada tanggal itu (`WASTE_EXCEEDS_STOCK`). Admin outlet mencatat
  untuk outletnya, hari ini atau kemarin, selama rekap tanggal itu belum dikirim
  (`WASTE_COUNT_SENT`). Super Admin mencatat untuk lokasi mana pun termasuk Pusat (Stok › Waste),
  dengan ringkasan jumlah kejadian per kategori; waste yang dicatat sesudah rekap terkirim
  memindahkan sebagian pemakaian menjadi waste. Tidak dihapus: salah catat dibatalkan dengan alasan,
  mutasinya dihapus. Tanpa persetujuan. Waste ikut di Riwayat Aktivitas outlet.
- Di tampilan ditulis **Barang Terbuang** (6 Des 2026, permintaan user: lebih formal dan umum);
  nama di kode dan database tetap `waste`. Admin outlet tidak punya menu sendiri lagi: pencatatan
  ada di tab kedua menu Rekap Stok (`/outlet/counts/waste`; alamat lama `/outlet/waste`
  dialihkan), supaya menu outlet tetap ringkas dan cakupan tidak bertambah.

## 8. Laporan, periode, dan riwayat

- Stok › Stok Barang: stok saat ini per lokasi dan tampilan Perbandingan 3 hari. Status stok:
  Tersedia, Stok Rendah (di bawah minimum), Habis; "Belum diatur" sebelum stok awal diisi.
- Stok › Pemakaian (`/super/stock/usage`): kartu stok per outlet per bulan (stok awal, masuk,
  keluar, stok akhir, pemakaian), dengan rincian setiap mutasi per barang dan tautan ke dokumen asalnya.
  Tombol Akhiri bulan ada di sini. — Masukan dosen: pergerakan setiap barang harus bisa ditelusuri.
- Akhiri bulan: mulai hari terakhir bulan (WIB), berurutan sejak bulan pertama yang punya data,
  konfirmasi dengan mengetik nama bulan, tidak bisa dibatalkan, dan mengunci data stok bulan itu.
- Ekspor Excel (ExcelJS, sel angka, huruf Inter), hanya Super Admin: rekap pembelian bulanan (barang
  × tanggal 1–31, total jumlah), kartu stok, dan stok saat ini; semuanya tanpa kolom harga atau
  nilai.
- Dashboard sebagai kesimpulan (arahan dosen 17 Des 2026, seperti Google Analytics; rinciannya tetap
  di halaman Stok dan Excel). Per gudang (Pusat, Lakuu, Tostii): jumlah barang habis (sisa ≤ 0) dan
  menipis (masih ada, di bawah minimum); barang habis di outlet dipecah "bisa dikirim Pusat" (stok
  Pusat > 0) dan "harus dibeli"; lima barang yang paling cepat habis (sisa ÷ rata-rata keluar per
  hari, dibulatkan ke bawah; barang tanpa perkiraan diurutkan dari sisa terdekat ke stok minimum);
  pergerakan bulan berjalan dibanding tanggal yang sama bulan lalu (banyaknya barang yang keluar,
  barang paling sering keluar, barang yang keluarnya paling naik, barang yang tidak keluar). Jumlah
  keluar tidak dijumlahkan antarbarang karena satuannya berbeda. Kiriman: yang disiapkan, yang di
  jalan, dan yang paling lama di jalan (sejak diberangkatkan). Gudang tanpa stok awal belum dihitung.
- Riwayat Aktivitas (`/super/audit`): aksi Buat, Ubah, Hapus dengan data lama, data baru, alasan,
  pengguna, dan waktu; ditulis sebagai kalimat. Bentuk tabel (6 Des 2026, mengikuti contoh dari
  user): saringan sebaris (jenis data, aksi, pengguna, rentang tanggal), jumlah total ditulis samar
  ("TOTAL (437)"), kolom Waktu, Pengguna (inisial, nama, peran), Jenis data (label berikon), Aksi
  (pil hijau/kuning/merah), Keterangan (dengan Rincian yang bisa dibuka). Di HP berupa daftar per
  hari. Tanpa ekspor CSV/PDF supaya cakupan tidak bertambah. Login tidak dicatat;
  simpan tanpa perubahan tidak menulis log; ganti kata sandi sendiri tidak ditampilkan.
- Riwayat Aktivitas admin outlet (`/outlet/audit`): log yang menyangkut outletnya saja (kolom
  `audit_logs.warehouse_id`), oleh siapa pun termasuk Super Admin, dan hanya rekap stok, koreksi
  rekap, kiriman, dan permintaan stok. Pembelian, akun, dan data master tidak ikut. Log lama diberi outlet saat migrasi `20261128090000_permintaan_stok`.
- Lonceng notifikasi Super Admin (`getAttentionItems`) berisi hal yang perlu ditindaklanjuti:
  rekap yang belum dikirim, permintaan stok yang menunggu, kiriman lama yang masih Disiapkan atau
  belum diterima, selisih belum diputuskan, barang Pusat di bawah minimum (ke Stok Barang › Pusat › Stok Rendah), dan
  opname Pusat bulanan: mulai tanggal 25 bila bulan itu belum ada opname (client, 6 Des 2026:
  opname bulanan; sebelumnya > 30 hari sejak opname terakhir). Tombol Akhiri bulan memperingatkan
  bila bulan itu belum diopname (tidak mencegah).
- Lonceng admin outlet: kiriman yang belum diterima, rekap kemarin yang belum dikirim, Cek Stok hari
  ini yang belum dikirim mulai pukul 21.00, barang di bawah stok minimum yang belum diminta dan
  belum dalam kiriman (ke Permintaan Stok), serta permintaan ditolak dan kiriman dibatalkan selama
  3 hari beserta alasannya. Semua notifikasi dihitung dari keadaan data, jadi hilang sendiri saat
  urusannya selesai; tanpa tabel notifikasi dan tanpa push (pengembangan lanjutan).
- Form Minta Barang (6 Des 2026): bagian "Data permintaan" seperti kepala dokumen (tanggal
  permintaan, outlet, diminta oleh: terisi otomatis dan hanya dibaca; catatan), lalu barang yang
  diminta. Semua kolom catatan di aplikasi cukup berlabel "Catatan", tanpa "(opsional)" dan tanpa
  contoh isian.
- Permintaan Stok outlet: barang yang punya target mendapat saran jumlah (target − stok), terisi
  saat barang dipilih; tombol "Isi sesuai target" menambahkan semua barang di bawah target. Form
  kiriman Super Admin menampilkan stok dan target outlet tujuan di samping stok Pusat.

## 9. Angka dan format

- Kolom jumlah membaca titik dan koma sebagai desimal (satu pemisah, maks. 3 desimal, maks. 11
  digit). Angka dikirim ke server sebagai teks desimal. — Spesifikasi 3.2.
- Tampilan: jumlah "1.500 gram", tanggal "22 Oktober 2026", bulan "Oktober 2026".

## 10. Tampilan

- **Hanya laptop** (6 Des 2026, keputusan user: semua admin memakai sistem dari laptop): tampilan
  khusus HP dihapus (header atas, navigasi bawah, daftar versi HP di samping tabel, label pendek).
  Sidebar selalu tampil; tabel selalu tampil. Pengujian browser hanya satu ukuran layar (laptop).
  Catatan tentang HP di bawah ini adalah riwayat keputusan sebelumnya.

- Gaya: marun #5d010c, krem #fefcef, cokelat latte #f3ebe1 untuk penanda lembut, huruf Inter di
  semua tempat (termasuk dropdown Radix buatan sendiri, toast, dan Excel). Arah tenang dan premium
  khas iOS, bukan efek kaca. — Keputusan pemilik; referensi UI Fixoria.
- Kartu bergaris tepi tipis tanpa bayangan (bayangan hanya untuk dialog, menu tarik-turun, laci HP,
  dan bilah yang menempel); `--radius` 8 px. Sidebar marun dengan menu aktif putih, bisa dikecilkan
  sampai ikon (Ctrl+B, disimpan di localStorage, dibaca sebelum halaman tampil).
- **Susunan menu** (6 Des 2026, permintaan user: menu berantakan, halaman satu alur disatukan):
  menu sidebar rata tanpa submenu; halaman satu alur menjadi tab bergaris bawah di bawah judul
  (`SectionTabs`, daftar di `src/config/navigation.ts`), judul halaman = nama menu, alamat halaman
  tidak berubah. Super Admin (7): Dashboard, Stok (Stok Barang · Pemakaian), Rekap Stok (Rekap
  Outlet · Opname Pusat · Barang Terbuang), Pengiriman (Kiriman · Permintaan), Pembelian, Data
  Master (Barang · Kategori · Akun), Riwayat Aktivitas. Admin outlet (4): Dashboard, Pengiriman
  (Kiriman Masuk · Permintaan), Rekap Stok (Rekap Stok · Barang Terbuang), Riwayat Aktivitas. Nama
  dan pola sama di kedua peran. HP: Super Admin empat menu + tombol Menu; admin outlet keempat menu
  langsung. Dashboard Super Admin (17 Des 2026, arahan dosen): bilah "Rekap masuk hari ini", tiga
  kontainer (Kiriman; stok habis Lakuu dan Tostii dengan angka merah dan warna usahanya: Lakuu Mocha Brown, Tostii Antique Brass (dari palet pilihan user, senada dengan marun dan krem), beda dari marun utama; latar kontainer pastel, warna tuanya di ikon dan nama), lalu pilihan lokasi Pusat · Lakuu ·
  Tostii untuk tabel Segera habis (5 baris) dan kartu Pergerakan bulan ini. Rekap Stok 7 Hari,
  Pembelian dan Pengiriman bulan ini, serta Stok Rendah per Lokasi dihapus (isinya ada di Rekap
  Stok, lonceng, dan kontainer).
- Pola bersama: kontrol segmen untuk pilihan lokasi dan tampilan, pencarian dan saringan di dalam
  kartu tabel, status berupa pil bertitik (`StatusBadge`), tabel berangka rata kanan, kaki tabel
  dengan pilihan 10/25/50 baris, pemilih bulan berupa tombol panah dan "Bulan ini" di kepala
  halaman, saringan langsung berlaku tanpa tombol Terapkan.
- Pesan berhasil memakai toast (sonner); pesan galat di dekat formulirnya. Teks penjelasan dibuat
  seminimal mungkin. — Tidak terlihat seperti buatan AI.
- Gerak seperlunya: fade 150 ms saat pindah menu utama, tombol mengecil 0,97 saat ditekan, durasi
  ≤ 300 ms, centang memantul sekali saat selesai.

## 11. Penulisan skripsi

Draf ada di folder `tugas-akhir/`.

- Bab III mengikuti arahan dosen pembimbing: tahap ICONIX ditulis rinci; rencana wawancara per
  narasumber (pemilik dan karyawan gerai) beserta poin utama pertanyaan masing-masing; pertanyaan
  spesifik dan rekap wawancara masuk lampiran; proses bisnis saat ini di Bab III (3.3) dan proses
  usulan di Bab IV (4.1.2). — Arahan bimbingan Bab 3.
- Bab III berisi rencana, Bab IV berisi hasil. Hasil wawancara (4.1.1) diturunkan menjadi kebutuhan
  fungsional dan nonfungsional (4.1.3), lalu tiap kebutuhan dialokasikan ke use case yang menjadi
  fitur. — Dosen menilai keterlacakan narasumber → kebutuhan → fitur.
- Metode cukup ICONIX Process; kerangka design science research (Hevner & Chatterjee) dibuang dari
  draf dan outline. — Skripsi kakak tingkat yang dijadikan contoh tidak memakainya.
- Susunan subbab Bab III tetap 3.1 sampai 3.11, dengan 3.3 Proses Bisnis Saat Ini.
- Use case dan kebutuhan fungsional tidak diubah dulu; disusun setelah sistem final. Bab III tidak
  bergantung pada nomor UC/FR atau nama fitur tertentu; bagian yang menunggu sistem final ditandai
  `[ISI]`, `[Lengkapi]`, atau `[Cek ulang]` (daftar rilis Tabel 3.2, bulan selesai, skenario uji
  konsistensi Tabel 3.11, contoh kode di Tabel 3.9 dan Gambar 3.7). — Sistem masih diperbaiki.
- Wawancara pemilik dan karyawan gerai dilakukan bersamaan tanpa catatan per orang. Lampiran ditulis
  jujur sebagai rekap per topik yang dikonfirmasi tiap narasumber, tanpa transkrip karangan. —
  Tidak ada catatan jawaban per narasumber.
- Waste, opname Gudang Pusat, dan status kiriman ditulis sebagai usulan peneliti pada review
  kebutuhan (berdasar literatur) yang wajib dikonfirmasi pemilik, bukan sebagai jawaban wawancara.
  — Fitur ini hasil riset sendiri, bukan permintaan client.
- Tidak ditulis: kalimat bahwa bagian gudang tidak diwawancarai, dan kolom Sumber di tabel
  kebutuhan fungsional. — Ditolak user.

## 12. Asumsi yang menunggu konfirmasi client

Dijawab client 6 Desember 2026. Yang diserahkan ke kami ("baiknya gimana") diputuskan dengan praktik
umum gudang F&B dan tetap ditandai asumsi.

**Sudah dikonfirmasi client**

- Bahan Tostii yang dihitung per gram (crumble, selai) tetap per gram; matcha Lakuu dan Tostii satu
  barang yang sama, per gram (Bubuk Matcha dan Matcha Strawberry).
- Waste: admin outlet mencatat waste outletnya, Super Admin mencatat waste Pusat, tanpa persetujuan.
- Opname Pusat bulanan (pengingat mulai tanggal 25).
- Tempat beli boleh kosong.
- Pengingat Cek Stok mulai 21.00.

**Masih asumsi (praktik umum F&B, diserahkan client)**

- Kategori barang: pemetaan 126 barang ke delapan kategori (client akan mengecek lagi).
- Satuan tetap mengikuti form lama, boleh desimal (0,5 pack): karyawan sudah terbiasa dan sistem
  tanpa konversi satuan.
- Saran stok minimum 1 hari dan target 4 hari pemakaian (rata-rata 14 hari, minimal 7 hari rekap).
- Wajib tanggal kedaluwarsa: bawaan kategori Bahan Baku Segar dan Bahan Olahan; peringatan mulai
  H-7, mendesak H-3, barang lewat diingatkan paling lama 30 hari.
- Pemakaian tidak wajar: lebih dari 2× rata-rata harian 7 hari, minimal 3 hari rekap.
- Perkiraan habis di Dashboard: rata-rata barang keluar per hari selama 14 hari sebelum hari ini,
  minimal 7 hari data (sebelum itu tampil "–"). Outlet: pemakaian di hari rekap terkirim, hari
  libur tidak dihitung. Pusat: kiriman keluar, semua hari sejak stok awal. Barang terbuang dan
  selisih opname tidak dihitung sebagai barang keluar. Perkiraan 3 hari atau kurang ditulis merah.

## 13. Perubahan terbaru

| Tanggal    | Keputusan                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-18 | Notifikasi kegiatan penting: kabar untuk outlet (kiriman disiapkan, dikirim, dibatalkan, permintaan disetujui, rekap dikoreksi Super Admin) dan untuk Super Admin (kiriman diterima lengkap atau kurang, rekap stok masuk); kabar sejenis lebih dari satu digabung. Pengingat kiriman yang belum ditekan Diterima mulai pukul 08.00 pagi sesudah hari dikirim (asumsi, perlu konfirmasi client). Tanpa migrasi.                                           |
| 2026-12-18 | Tanda tangan wajib di surat jalan: pengirim dan pengantar menandatangani di dialog Kirim (bila pengirim mengantar sendiri, cukup satu), penerima wajib menandatangani sebelum Diterima (juga di server). Kiriman dari pembelian ke outlet dimulai Disiapkan dan dikirim dengan tanda tangan; setelah dikirim, barang ke outlet itu terkunci di ubah pembelian. Surat jalan menampilkan tiga tanda tangan. Migrasi `20261218120000_tanda_tangan_pengirim`. |
| 2026-12-17 | Tampilan Dashboard baru: kontainer Kiriman, Lakuu, dan Tostii (warna usaha), pilihan lokasi dengan tabel Segera habis dan kartu Pergerakan bulan ini; Rekap Stok 7 Hari, angka pembelian/pengiriman bulan ini, dan Stok Rendah per Lokasi dihapus. Tanpa migrasi.                                                                                                                                                                                         |
| 2026-12-17 | Data Dashboard sebagai kesimpulan: habis dan menipis per gudang, bisa dikirim Pusat atau harus dibeli, lima barang paling cepat habis, pergerakan dibanding bulan lalu, dan kiriman di jalan. Tanpa migrasi.                                                                                                                                                                                                                                              |
| 2026-12-17 | Tanpa harga dan nilai rupiah: harga master, harga per baris pembelian, nominal nota, nilai persediaan, nilai kiriman dan barang terbuang, peringatan kenaikan harga, dan kolom harga di Excel dihapus; riwayat harga di rincian barang menjadi riwayat pembelian. Migrasi `20261217120000_hapus_harga`.                                                                                                                                                   |
| 2026-12-06 | Penulisan skripsi: design science research dibuang dari Bab III dan outline (metode cukup ICONIX); Bab III disesuaikan arahan dosen dan dilepas dari nomor UC/FR (bagian 11).                                                                                                                                                                                                                                                                             |
| 2026-12-06 | Hanya laptop: tampilan khusus HP dihapus (navigasi bawah, header HP, daftar versi HP); Playwright hanya proyek laptop. Tanpa migrasi.                                                                                                                                                                                                                                                                                                                     |
| 2026-12-06 | Susunan menu baru: 7 menu Super Admin dan 4 menu outlet tanpa submenu, halaman satu alur jadi tab (Rekap Stok, Pengiriman, Data Master, Stok); Dashboard tanpa bagian dobel. Tanpa migrasi.                                                                                                                                                                                                                                                               |
| 2026-12-06 | Polesan Super Admin: Daftar Belanja, tampilan Tidak bergerak, Pemakaian Mingguan, dan ringkasan waktu pengiriman dihapus (tumpang tindih); target Pusat (stok maksimum) tidak dipakai lagi; deskripsi halaman, kalimat penjelasan di pop up (kecuali peringatan yang tidak bisa dibatalkan), dan contoh isian dihapus. Tanpa migrasi.                                                                                                                     |
| 2026-12-06 | Perbaikan halaman admin outlet: Waste ditulis Barang Terbuang dan pindah ke tab Rekap Stok, form Minta Barang berkepala dokumen, label catatan diseragamkan, Riwayat Aktivitas berbentuk tabel dengan total samar. Tanpa migrasi.                                                                                                                                                                                                                         |
| 2026-12-06 | Jawaban client: opname Pusat bulanan (pengingat mulai tgl 25, peringatan di Akhiri bulan), barang mati 6 bulan, matcha Lakuu–Tostii digabung (per gram), wajib tanggal kedaluwarsa untuk barang bertanda, saran stok minimum/target outlet. Migrasi `20261206090000_gabung_matcha` dan `20261206094803_wajib_kedaluwarsa`.                                                                                                                                |
| 2026-12-06 | Tahap 3 #14: pilihan Bulanan/Mingguan di Pemakaian (minggu Senin–Minggu dipotong batas bulan) dengan nilai per minggu. Tanpa migrasi.                                                                                                                                                                                                                                                                                                                     |
| 2026-12-06 | Tahap 3 #13: tampilan Tidak bergerak di halaman Stok (lambat > 14 hari, mati > 30 hari tanpa barang keluar) dengan nilai rata-rata. Tanpa migrasi.                                                                                                                                                                                                                                                                                                        |
| 2026-12-05 | Tahap 3 #12: rata-rata waktu pengiriman per outlet per bulan (dikirim → diterima, diminta → diterima) di halaman Pengiriman. Tanpa migrasi.                                                                                                                                                                                                                                                                                                               |
| 2026-12-05 | Tahap 3 #11: peringatan pemakaian tidak wajar (> 2× rata-rata 7 hari) di konfirmasi Cek Stok dan notifikasi Super Admin. Tanpa migrasi.                                                                                                                                                                                                                                                                                                                   |
| 2026-12-05 | Tahap 2 #10: tanggal kedaluwarsa opsional di pembelian, perkiraan sisa FIFO atas stok gabungan, notifikasi H-7/H-3/lewat untuk Super Admin. Migrasi `20261205032517_kedaluwarsa_pembelian`.                                                                                                                                                                                                                                                               |
| 2026-12-05 | Tahap 2 #9: nilai persediaan rata-rata tertimbang bulanan (satu harga semua lokasi) untuk Stok Barang, ringkasan per lokasi, kiriman, waste, Pemakaian, dan Excel. Tanpa migrasi.                                                                                                                                                                                                                                                                         |
| 2026-12-05 | Tahap 2 #8: peringatan kenaikan harga (> 20% dari rata-rata tertimbang 90 hari) di form, konfirmasi, rincian pembelian, dan notifikasi Super Admin. Tanpa migrasi.                                                                                                                                                                                                                                                                                        |
| 2026-12-05 | Tahap 2 #7: harga total dan tempat beli (teks bebas, pemasok tidak tetap) per baris pembelian, riwayat harga pembelian di rincian barang, harga terakhir = pembelian atau master yang lebih baru. Migrasi `20261205014550_harga_tempat_beli`.                                                                                                                                                                                                             |
| 2026-12-03 | Target stok (maksimum Pusat, target outlet), Daftar Belanja Pusat, saran jumlah permintaan, dan notifikasi tambahan untuk Super Admin dan admin outlet. Migrasi `20261203220000_target_stok`.                                                                                                                                                                                                                                                             |
| 2026-12-03 | Waste berkategori (outlet dan Pusat), status kiriman Disiapkan → Dikirim → Diterima, permintaan "Diminta", delapan kategori barang FNB. Migrasi `20261203170000` sampai `20261203200100`.                                                                                                                                                                                                                                                                 |
| 2026-12-03 | Opname Gudang Pusat (Stok › Opname Pusat), sisa di akhir hari, selisih jadi penyesuaian. Migrasi `20261203150000_jenis_hitung_opname` dan `20261203150100_opname_pusat`.                                                                                                                                                                                                                                                                                  |
| 2026-12-03 | Kiriman yang dibatalkan tidak lagi dihapus (status Dibatalkan + alasan), termasuk kiriman dari pembelian. Migrasi `20261203120000_status_kiriman_dibatalkan` dan `20261203120100_kiriman_dibatalkan`.                                                                                                                                                                                                                                                     |
| 2026-11-28 | Permintaan stok dari admin outlet (setujui lewat kiriman, boleh ubah jumlah; tolak beralasan) dan Riwayat Aktivitas admin outlet. Migrasi `20261128090000_permintaan_stok`.                                                                                                                                                                                                                                                                               |
| 2026-11-27 | Project dibersihkan: empat migrasi digabung jadi `20261127120000_init`; database demo, UAT, dan volume Docker lama dihapus; database uji dikosongkan; foto nota uji yang tidak dipakai dan cache build dihapus; berkas ini diringkas dari 280 KB menjadi keputusan yang berlaku.                                                                                                                                                                          |
