// Bilah simpan di bawah form panjang. Menempel rata di tepi bawah layar (di atas navigasi bawah pada
// HP), selebar area isi, dengan garis tepi atas; bukan kartu melayang. Margin negatif menyamai
// padding <main> supaya bilah menyentuh kedua tepi dan, di akhir halaman, tepi bawah layar. mt-auto:
// pada halaman pendek bilah tetap di dasar layar, tidak menggantung di tengah.
export const actionBarClass =
  "sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-fib-2 mt-auto -mb-10 border-t bg-card px-fib-2 py-fib-2 sm:-mx-fib-3 sm:px-fib-3 lg:bottom-0 lg:-mx-(--gutter) lg:-mb-fib-4 lg:px-(--gutter)";
