// Menu dianggap aktif di halamannya sendiri dan di semua halaman di bawahnya.
export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Dari beberapa menu yang cocok, hanya yang alamatnya paling panjang yang aktif
// (di /super/stock/review, "Tinjau penyesuaian" aktif, bukan "Stok saat ini").
export function activeHref(pathname: string | null, hrefs: string[]) {
  if (pathname === null) return null;
  return (
    hrefs.filter((href) => isActivePath(pathname, href)).sort((a, b) => b.length - a.length)[0] ??
    null
  );
}
