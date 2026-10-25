"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

// Notifikasi berhasil setelah pindah halaman (misalnya ?saved=1 sesudah menyimpan). Tampil sekali
// sebagai notifikasi hijau, lalu tanda di alamat dihapus supaya tidak muncul lagi saat dimuat ulang.
export function FlashToast({ message }: { message: string }) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    toast.success(message, { id: message });
    router.replace(pathname, { scroll: false });
  }, [message, pathname, router]);
  return null;
}
