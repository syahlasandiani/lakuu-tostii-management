// Membaca kolom jumlah (spesifikasi 3.2). Titik dan koma sama-sama dibaca desimal; bentuk yang
// meragukan ditolak, tidak ditebak. Hasilnya teks desimal baku ("0.5"), bukan bilangan pecahan biner.

export const QUANTITY_MESSAGES = {
  empty: "Jumlah belum diisi.",
  notNumber: "Jumlah harus berupa angka, misalnya 5 atau 0,5.",
  negative: "Jumlah tidak boleh kurang dari 0.",
  ambiguous: "Tulis jumlah tanpa pemisah ribuan, misalnya 1500 atau 0,5.",
  tooManyDecimals: "Jumlah paling banyak 3 angka di belakang koma.",
  wholeOnly: "Barang bersatuan pcs harus bilangan bulat, misalnya 1500.",
  tooLarge: "Jumlah terlalu besar.",
} as const;

export type ParsedQuantity =
  | { kind: "empty" }
  | { kind: "invalid"; message: string }
  // value untuk tampilan dan pratinjau; text untuk dikirim ke server.
  | { kind: "valid"; value: number; text: string };

export function parseQuantity(input: string, { wholeOnly = false } = {}): ParsedQuantity {
  const raw = input.trim();
  if (raw === "") return { kind: "empty" };
  if (raw.startsWith("-")) {
    return /^-\d/.test(raw)
      ? { kind: "invalid", message: QUANTITY_MESSAGES.negative }
      : { kind: "invalid", message: QUANTITY_MESSAGES.notNumber };
  }
  if (!/^[\d.,]+$/.test(raw) || !/\d/.test(raw)) {
    return { kind: "invalid", message: QUANTITY_MESSAGES.notNumber };
  }
  // Lebih dari satu pemisah ("1.500,5" atau "1.500.000") ambigu.
  if ((raw.match(/[.,]/g) ?? []).length > 1) {
    return { kind: "invalid", message: QUANTITY_MESSAGES.ambiguous };
  }
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(raw);
  if (!match) return { kind: "invalid", message: QUANTITY_MESSAGES.notNumber };
  const whole = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (fraction.length > 3) return { kind: "invalid", message: QUANTITY_MESSAGES.tooManyDecimals };
  if (whole.length > 11) return { kind: "invalid", message: QUANTITY_MESSAGES.tooLarge };
  if (wholeOnly && fraction !== "")
    return { kind: "invalid", message: QUANTITY_MESSAGES.wholeOnly };
  const text = fraction ? `${whole}.${fraction}` : whole;
  return { kind: "valid", value: Number(text), text };
}

// Isian jumlah yang ditulis ulang saat kolom ditinggalkan: "0.5" menjadi "0,5" (tanpa pemisah
// ribuan, supaya tetap terbaca sama bila disimpan lagi).
export function rewriteQuantity(input: string) {
  const parsed = parseQuantity(input);
  return parsed.kind === "valid" ? parsed.text.replace(".", ",") : input;
}

// Stok disimpan sampai 3 angka di belakang koma.
export function roundQuantity(value: number) {
  return Math.round(value * 1000) / 1000;
}
