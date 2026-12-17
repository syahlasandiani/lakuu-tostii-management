// Pesan kolom alasan atau catatan wajib (minimal 3 huruf, sama dengan aturan di server): kosong
// diminta ditulis; sudah diisi tetapi terlalu pendek diberi tahu batasnya, bukan disuruh menulis lagi.
export function shortTextError(value: string, emptyMessage: string, noun = "Alasan") {
  const length = value.trim().length;
  if (length === 0) return emptyMessage;
  if (length < 3) return `${noun} minimal 3 huruf.`;
  return undefined;
}
