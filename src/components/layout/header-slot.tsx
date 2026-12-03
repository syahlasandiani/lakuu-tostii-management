"use client";

import { useEffect, useRef } from "react";

// Tempat lonceng notifikasi Super Admin di laptop: di ujung kanan baris judul halaman
// (diisi NotificationBellSlot di AppShell). Judul halaman bisa sudah tampil dari HTML yang dialirkan
// sebelum React menghidrasinya; bila lonceng dipasang ke dalamnya lebih dulu, hidrasi gagal karena
// ada isi yang tidak dikenal. Karena itu tempat ini baru ditandai siap setelah terhidrasi.
export function HeaderSlot() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    ref.current?.setAttribute("data-ready", "");
  }, []);
  return <span ref={ref} data-header-slot className="hidden lg:contents" />;
}
