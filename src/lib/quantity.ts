// Membaca angka di kolom jumlah (Bagian 5.7 dan 5.9 aturan proses bisnis).
// Titik atau koma sama-sama dibaca desimal: "0.5" dan "0,5" keduanya 0,5.

export type ParsedQuantity =
  | { kind: "empty" }
  | { kind: "invalid" }
  | {
      kind: "valid";
      value: number;
      // Pola ambigu: pemisah diikuti tepat tiga angka ("1.500"). Bisa berarti 1,5 atau 1500,
      // jadi pengguna diminta memilih sebelum disimpan. "0.125" tidak ambigu.
      ambiguous: boolean;
      thousandsValue: number;
    };

export function parseQuantity(input: string): ParsedQuantity {
  const text = input.trim();
  if (text === "") return { kind: "empty" };
  if (!/^\d+([.,]\d+)?$/.test(text)) return { kind: "invalid" };

  return {
    kind: "valid",
    value: Number(text.replace(",", ".")),
    ambiguous: /^[1-9]\d{0,2}[.,]\d{3}$/.test(text),
    thousandsValue: Number(text.replace(/[.,]/, "")),
  };
}

// Stok disimpan sampai 3 angka di belakang koma (Bagian 5.5).
export function roundQuantity(value: number) {
  return Math.round(value * 1000) / 1000;
}
