// Aturan absensi yang masih ASUMSI (menunggu konfirmasi client). Diubah di sini saja.

// Lama kerja dibulatkan ke bawah per kelipatan ini (menit). 9 jam 18 menit → 9 jam.
export const ATTENDANCE_ROUNDING_MINUTES = 30;

// Radius bawaan outlet (meter) untuk tombol absen.
export const DEFAULT_GEOFENCE_RADIUS = 150;

// Lokasi HP yang kurang akurat dari ini (meter) ditolak; minta coba lagi.
export const MAX_LOCATION_ACCURACY = 150;

// Kelonggaran untuk galat GPS: jarak boleh melebihi radius sebesar akurasi HP, paling banyak ini.
export const MAX_ACCURACY_ALLOWANCE = 50;
