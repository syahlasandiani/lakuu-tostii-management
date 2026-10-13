// Hiasan panel merek di halaman login: titik-titik halus, dua cahaya yang bergeser pelan,
// dan beberapa bentuk kotak (seperti kardus stok) yang mengambang. Murni CSS, tanpa data.
export function LoginBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* Titik-titik, memudar ke arah tepi */}
      <div className="absolute inset-0 bg-[radial-gradient(circle,rgb(254_252_239/0.14)_1px,transparent_1px)] bg-[size:21px_21px] [mask-image:radial-gradient(ellipse_at_70%_30%,black,transparent_70%)]" />

      {/* Cahaya */}
      <div className="absolute -top-40 -right-48 size-[34rem] animate-drift rounded-full bg-[#8a1c2b] opacity-60 blur-3xl" />
      <div className="absolute -bottom-32 -left-24 size-[21rem] animate-drift rounded-full bg-cream opacity-10 blur-3xl [animation-delay:-14s]" />

      {/* Bentuk mengambang */}
      <div className="absolute top-[13%] right-[13%] size-52 animate-float rounded-3xl border border-cream/15 bg-cream/[0.03] [--float-rotate:12deg]" />
      <div className="absolute top-[23%] right-[38%] size-32 animate-float-slow rounded-2xl border border-cream/20 bg-cream/[0.04] [--float-rotate:-8deg]" />
      <div className="absolute right-[8%] bottom-[21%] size-20 animate-float rounded-xl border border-cream/20 [--float-rotate:21deg] [animation-delay:-6s]" />
      <div className="absolute bottom-[13%] left-[55%] size-13 animate-float-slow rounded-full border border-cream/25 [animation-delay:-9s]" />
    </div>
  );
}
