import { parseQuantity, rewriteQuantity } from "@/lib/quantity";

// Isian jumlah yang diketik pengguna (spesifikasi 3.2).
export type QuantityEntry = { text: string };

export const emptyQuantityEntry: QuantityEntry = { text: "" };

export type QuantityResult =
  | { kind: "empty" }
  | { kind: "invalid"; message: string }
  // value untuk tampilan dan pratinjau; text dikirim ke server apa adanya.
  | { kind: "ready"; value: number; text: string };

export function resolveQuantityEntry(
  entry: QuantityEntry,
  { wholeOnly = false } = {},
): QuantityResult {
  const parsed = parseQuantity(entry.text, { wholeOnly });
  if (parsed.kind === "empty") return { kind: "empty" };
  if (parsed.kind === "invalid") return { kind: "invalid", message: parsed.message };
  return { kind: "ready", value: parsed.value, text: parsed.text };
}

// Saat kolom ditinggalkan, isinya ditulis ulang sesuai hasil bacaan.
export function rewriteQuantityEntry(entry: QuantityEntry): QuantityEntry {
  return { text: rewriteQuantity(entry.text) };
}
