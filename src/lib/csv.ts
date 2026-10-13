// Mengunduh tabel sebagai file CSV yang bisa dibuka di Excel.
// Pemisah titik koma dan tanda BOM dipakai agar Excel berbahasa Indonesia membacanya dengan benar.
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (value: string | number) => {
    const text = String(value);
    return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const content = rows.map((row) => row.map(escape).join(";")).join("\n");
  const blob = new Blob(["﻿" + content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
