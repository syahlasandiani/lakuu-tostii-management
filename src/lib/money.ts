// Membaca kolom harga dan rupiah (spesifikasi 3.2). Awalan "Rp" boleh. Titik hanya pemisah ribuan
// dan setiap kelompok setelah titik harus tepat 3 angka. Harga boleh koma desimal (maks. 2 angka);
// rupiah selalu bilangan bulat. Hasilnya teks desimal baku ("17000.5").

export const MONEY_MESSAGES = {
  empty: "Angka belum diisi.",
  notNumber: "Isi dengan angka, misalnya 17.000.",
  negative: "Angka tidak boleh kurang dari 0.",
  ambiguous: "Titik hanya untuk pemisah ribuan, misalnya 17.000. Untuk desimal pakai koma.",
  tooManyDecimals: "Paling banyak 2 angka di belakang koma, misalnya 530,5.",
  wholeOnly: "Rupiah harus bilangan bulat, tanpa koma.",
  tooLarge: "Angka terlalu besar.",
} as const;

export type ParsedMoney =
  { kind: "empty" } | { kind: "invalid"; message: string } | { kind: "valid"; value: string };

// allowDecimals: kolom harga per satuan (maks. 12 digit bulat). Tanpa itu: kolom rupiah (maks. 16).
export function parseMoney(input: string, { allowDecimals = false } = {}): ParsedMoney {
  const text = input.trim().replace(/^rp\s*/i, "");
  if (text === "") return { kind: "empty" };
  if (/^-\s*\d/.test(text)) return { kind: "invalid", message: MONEY_MESSAGES.negative };
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) {
    return { kind: "invalid", message: MONEY_MESSAGES.notNumber };
  }
  const [wholePart, fraction, ...rest] = text.split(",");
  if (rest.length > 0) return { kind: "invalid", message: MONEY_MESSAGES.ambiguous };
  if (fraction !== undefined) {
    if (!allowDecimals) return { kind: "invalid", message: MONEY_MESSAGES.wholeOnly };
    if (!/^\d+$/.test(fraction)) return { kind: "invalid", message: MONEY_MESSAGES.notNumber };
    if (fraction.replace(/0+$/, "").length > 2) {
      return { kind: "invalid", message: MONEY_MESSAGES.tooManyDecimals };
    }
  }
  if (!/^\d+$/.test(wholePart) && !/^\d{1,3}(\.\d{3})+$/.test(wholePart)) {
    return { kind: "invalid", message: MONEY_MESSAGES.ambiguous };
  }
  const whole = wholePart.replace(/\./g, "").replace(/^0+(?=\d)/, "");
  if (whole.length > (allowDecimals ? 12 : 16)) {
    return { kind: "invalid", message: MONEY_MESSAGES.tooLarge };
  }
  const decimals = (fraction ?? "").replace(/0+$/, "");
  return { kind: "valid", value: decimals ? `${whole}.${decimals}` : whole };
}

// Isian yang ditulis ulang saat kolom ditinggalkan: "17000" menjadi "17.000", "530.5" tetap
// ditolak, "17000,5" menjadi "17.000,5".
export function rewriteMoney(input: string, options: { allowDecimals?: boolean } = {}) {
  const parsed = parseMoney(input, options);
  if (parsed.kind !== "valid") return input;
  const [whole, fraction] = parsed.value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction ? `${grouped},${fraction}` : grouped;
}
