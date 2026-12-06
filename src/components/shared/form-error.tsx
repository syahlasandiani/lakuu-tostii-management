"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { CircleAlert } from "lucide-react";

// Pesan galat formulir. Selain tertulis di dekat tombolnya, setiap pesan juga muncul sebagai
// notifikasi merah di atas layar, sama seperti notifikasi berhasil, supaya selalu terlihat walau
// formulirnya panjang. Diumumkan ke pembaca layar saat muncul.
export function FormError({ message }: { message?: string | null }) {
  useEffect(() => {
    if (message) toast.error(message, { id: message });
  }, [message]);

  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-fib-1 rounded-lg bg-destructive-soft p-fib-2 text-sm text-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}
