import { useId } from "react";

import { cn } from "@/lib/utils";

// Ikon logo (opsi 3, file asli di tugas-akhir/logo/opsi-3-biji-kopi): biji kopi melambangkan bahan
// baku, garis di bawahnya level stok. "solid": kotak marun untuk latar terang. "light": tanpa latar,
// untuk latar marun; krem di panel login, putih di sidebar (lewat color).
export function LogoMark({
  variant = "solid",
  color = "#fefcef",
  className,
}: {
  variant?: "solid" | "light";
  // Warna logo varian "light".
  color?: string;
  className?: string;
}) {
  const maskId = useId();

  if (variant === "solid") {
    return (
      <svg viewBox="0 0 64 64" className={cn("size-10 shrink-0", className)} aria-hidden>
        <rect width="64" height="64" rx="14" fill="#5d010c" />
        <ellipse cx="32" cy="29" rx="13" ry="18" transform="rotate(35 32 29)" fill="#fefcef" />
        <path
          d="M40.5 15 C31 22 37 34 23.5 43"
          fill="none"
          stroke="#5d010c"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M14 53 H50"
          stroke="#f3edd3"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path d="M14 53 H36" stroke="#fefcef" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="8 9 48 48" className={cn("size-10 shrink-0", className)} aria-hidden>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <ellipse cx="32" cy="29" rx="13" ry="18" transform="rotate(35 32 29)" fill="#fff" />
        <path
          d="M40.5 15 C31 22 37 34 23.5 43"
          fill="none"
          stroke="#000"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </mask>
      <rect width="64" height="64" fill={color} mask={`url(#${maskId})`} />
      <path d="M14 53 H50" stroke={color} strokeWidth="3" strokeLinecap="round" opacity="0.3" />
      <path d="M14 53 H36" stroke={color} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
