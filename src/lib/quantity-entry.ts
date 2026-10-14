import { parseQuantity, roundQuantity } from "@/lib/quantity";

// Isian jumlah yang diketik pengguna, beserta pilihannya bila angkanya ambigu ("1.500").
export type QuantityEntry = {
  text: string;
  reading: "decimal" | "thousands" | null;
};

export const emptyQuantityEntry: QuantityEntry = { text: "", reading: null };

export type QuantityResult =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "ambiguous"; decimal: number; thousands: number }
  | { kind: "ready"; value: number };

export function resolveQuantityEntry(entry: QuantityEntry): QuantityResult {
  const parsed = parseQuantity(entry.text);
  if (parsed.kind === "empty") return { kind: "empty" };
  if (parsed.kind === "invalid") return { kind: "invalid" };
  const decimal = roundQuantity(parsed.value);
  const thousands = roundQuantity(parsed.thousandsValue);
  if (parsed.ambiguous && entry.reading === null) return { kind: "ambiguous", decimal, thousands };
  return {
    kind: "ready",
    value: parsed.ambiguous && entry.reading === "thousands" ? thousands : decimal,
  };
}
