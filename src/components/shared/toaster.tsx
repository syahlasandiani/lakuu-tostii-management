"use client";

import { Toaster as Sonner } from "sonner";

// Notifikasi singkat setelah menyimpan, sama di semua halaman.
export function Toaster() {
  return (
    <Sonner
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: "font-sans text-sm",
        },
      }}
    />
  );
}
