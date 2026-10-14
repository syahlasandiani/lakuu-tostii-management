// Aturan baca kolom rupiah dan harga (briefing: Aturan input): titik dibaca pemisah ribuan,
// koma dibaca desimal. "17.000" berarti 17000; "17.000,50" berarti 17000,5.
export type ParsedMoney =
  { kind: "empty" } | { kind: "invalid" } | { kind: "valid"; value: string };

export function parseMoney(input: string, { allowDecimals = false } = {}): ParsedMoney {
  const text = input.trim().replace(/^rp\s*/i, "");
  if (text === "") return { kind: "empty" };
  const pattern = allowDecimals
    ? /^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/
    : /^\d{1,3}(\.\d{3})*$|^\d+$/;
  if (!pattern.test(text)) return { kind: "invalid" };
  const [whole, fraction] = text.replace(/\./g, "").split(",");
  const normalized = whole.replace(/^0+(?=\d)/, "");
  return { kind: "valid", value: fraction ? `${normalized}.${fraction}` : normalized };
}
