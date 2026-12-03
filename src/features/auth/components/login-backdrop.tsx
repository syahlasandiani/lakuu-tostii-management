import type { CSSProperties } from "react";

import { LogoMark } from "@/components/layout/logo-mark";

// Biji kopi kecil yang bergerak pelan. Posisi dalam persen panel, ukuran dalam px, tilt kemiringan
// dasar, lalu durasi dan jeda supaya tiap biji tidak bergerak serempak.
const beans = [
  { top: "21%", left: "62%", size: 34, tilt: 24, opacity: 0.18, duration: 13, delay: 0 },
  { top: "34%", left: "16%", size: 21, tilt: -18, opacity: 0.14, duration: 11, delay: -4 },
  { top: "47%", left: "44%", size: 55, tilt: 40, opacity: 0.1, duration: 17, delay: -8 },
  { top: "62%", left: "12%", size: 34, tilt: 8, opacity: 0.12, duration: 15, delay: -2 },
  { top: "14%", left: "36%", size: 13, tilt: -30, opacity: 0.22, duration: 9, delay: -6 },
  { top: "76%", left: "34%", size: 21, tilt: 60, opacity: 0.16, duration: 12, delay: -10 },
];

// Biji kopi polos (tanpa garis level seperti di logo), krem dengan belahan di tengah.
function Bean({ size, style }: { size: number; style: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 40 56"
      width={size}
      height={size * 1.4}
      className="absolute animate-bean"
      style={style}
    >
      <ellipse cx="20" cy="28" rx="18" ry="26" fill="#fefcef" />
      <path
        d="M27 5 C14 17 27 38 13 51"
        fill="none"
        stroke="#5d010c"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Hiasan panel merek di halaman login: pola titik halus, cahaya lembut yang bergeser, biji kopi
// kecil yang naik turun pelan, dan biji kopi logo berukuran besar yang samar di sudut kanan bawah.
// Pengguna yang meminta gerak dikurangi melihat semuanya diam (lihat globals.css).
export function LoginBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[radial-gradient(circle,rgb(254_252_239/0.14)_1px,transparent_1px)] bg-[size:21px_21px] [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_70%)]" />
      <div className="absolute -top-[13%] -right-[21%] size-[34rem] animate-glow rounded-full bg-[#8a1c2b] opacity-50 blur-3xl" />
      {beans.map((bean) => (
        <Bean
          key={`${bean.top}-${bean.left}`}
          size={bean.size}
          style={
            {
              top: bean.top,
              left: bean.left,
              opacity: bean.opacity,
              "--tilt": `${bean.tilt}deg`,
              animationDuration: `${bean.duration}s`,
              animationDelay: `${bean.delay}s`,
            } as CSSProperties
          }
        />
      ))}
      <LogoMark
        variant="light"
        className="absolute -right-[21%] -bottom-[13%] size-[34rem] opacity-[0.05]"
      />
    </div>
  );
}
