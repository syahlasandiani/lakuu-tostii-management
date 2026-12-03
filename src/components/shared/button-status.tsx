import { Check, LoaderCircle } from "lucide-react";

// Isi tombol simpan. Saat diproses: ikon putar yang baru tampil setelah 200 ms (simpan yang cepat
// tidak berkedip). Saat berhasil dan halaman sedang berpindah: centang yang muncul sekali.
export function ButtonStatus({
  pending,
  done = false,
  pendingLabel = "Menyimpan...",
  doneLabel = "Tersimpan",
  icon,
  children,
}: {
  pending: boolean;
  done?: boolean;
  pendingLabel?: string;
  doneLabel?: string;
  // Ikon tombol saat diam, misalnya ikon kiriman.
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  if (done) {
    return (
      <>
        <Check className="animate-pop" aria-hidden />
        {doneLabel}
      </>
    );
  }
  if (pending) {
    return (
      <>
        <LoaderCircle className="animate-spinner" aria-hidden />
        {pendingLabel}
      </>
    );
  }
  return (
    <>
      {icon}
      {children}
    </>
  );
}
