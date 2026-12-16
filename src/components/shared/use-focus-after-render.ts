"use client";

import { useEffect, useRef } from "react";

// Memindah fokus setelah render berikutnya, misalnya ke kolom baris baru setelah "Tambah barang"
// atau ke baris tetangga setelah satu baris dihapus, supaya pengguna keyboard tidak terlempar ke
// awal halaman. Id dicoba berurutan; yang pertama ada dan tidak nonaktif yang difokus.
export function useFocusAfterRender() {
  const pending = useRef<string[] | null>(null);

  useEffect(() => {
    const ids = pending.current;
    if (!ids) return;
    pending.current = null;
    for (const id of ids) {
      const element = document.getElementById(id);
      if (element && !element.hasAttribute("disabled")) {
        element.focus();
        return;
      }
    }
  });

  return (...ids: string[]) => {
    pending.current = ids;
  };
}
