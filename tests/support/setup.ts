import "dotenv/config";

// Semua kode yang membuka koneksi database selama pengujian diarahkan ke database uji.
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
