import type { PoolConfig } from "pg";

// Koneksi database selalu memakai zona sesi UTC. Adapter Prisma menulis waktu (timestamptz)
// dalam UTC tanpa keterangan zona; bila zona sesi Asia/Jakarta, PostgreSQL membacanya sebagai
// WIB sehingga waktu tersimpan 7 jam terlalu awal. Tanggal bisnis (kolom DATE) tidak terpengaruh.
export function pgConfig(connectionString: string | undefined): PoolConfig {
  return { connectionString, options: "-c TimeZone=UTC" };
}
