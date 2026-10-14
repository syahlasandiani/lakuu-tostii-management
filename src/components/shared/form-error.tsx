import { CircleAlert } from "lucide-react";

// Pesan galat di atas tombol form. Diumumkan ke pembaca layar saat muncul.
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-fib-1 rounded-lg bg-red-50 p-fib-2 text-sm text-red-800"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}
