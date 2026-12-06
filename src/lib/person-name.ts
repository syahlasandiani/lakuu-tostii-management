// Penulisan nama orang yang seragam di semua dokumen (surat jalan, rincian kiriman): spasi
// berlebih dibuang dan setiap kata diawali huruf kapital, misalnya "  budi   SANTOSO" menjadi
// "Budi Santoso". Dipakai saat nama diketik bebas (pembawa barang, penerima).
export function formatPersonName(raw: string) {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word
        .split("-")
        .map(
          (part) => part.charAt(0).toLocaleUpperCase("id") + part.slice(1).toLocaleLowerCase("id"),
        )
        .join("-"),
    )
    .join(" ");
}

// Inisial untuk lingkaran avatar: huruf pertama dua kata pertama, misalnya "Admin Tostii" → "AT".
export function nameInitials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
