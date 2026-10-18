-- Sebelum migrasi ini, aplikasi terhubung dengan zona sesi bawaan server (di Docker: Asia/Jakarta).
-- Adapter Prisma menulis waktu UTC tanpa keterangan zona, sehingga semua kolom timestamptz yang
-- ditulis aplikasi tersimpan lebih awal sebesar selisih zona itu (7 jam). Mulai sekarang koneksi
-- aplikasi memakai zona UTC (src/server/db-config.ts); data lama digeser sekali di sini.
-- Bila zona server sudah UTC, selisihnya 0 dan tidak ada yang berubah.
DO $$
DECLARE
  shift interval := make_interval(secs => extract(timezone from now()));
  col record;
BEGIN
  IF shift = interval '0' THEN
    RETURN;
  END IF;
  FOR col IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND data_type = 'timestamp with time zone'
      AND table_name <> '_prisma_migrations'
  LOOP
    EXECUTE format('UPDATE %I SET %I = %I + $1 WHERE %I IS NOT NULL',
      col.table_name, col.column_name, col.column_name, col.column_name) USING shift;
  END LOOP;
END $$;
