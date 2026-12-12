// Bilah simpan di bawah form panjang. Menempel rata di tepi bawah layar, selebar area isi, dengan
// garis tepi atas; bukan kartu melayang. Margin negatif menyamai padding <main> supaya bilah
// menyentuh kedua tepi dan, di akhir halaman, tepi bawah layar. mt-auto: pada halaman pendek bilah
// tetap di dasar layar, tidak menggantung di tengah.
export const actionBarClass =
  "sticky bottom-0 z-20 -mx-(--gutter) mt-auto -mb-fib-4 border-t bg-card px-(--gutter) py-fib-2";
