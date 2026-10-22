// Menu dianggap aktif di halamannya sendiri dan di semua halaman di bawahnya.
export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

type Matchable = { href: string; match?: readonly string[] };

// Dari beberapa menu yang cocok, hanya yang alamatnya paling panjang yang aktif
// (di /super/stock/purchases/12, tab "Pembelian" aktif, bukan tab "Stok"). Mengembalikan href menu itu.
export function activeHref(pathname: string | null, items: (string | Matchable)[]) {
  if (pathname === null) return null;
  let best: { href: string; length: number } | null = null;
  for (const entry of items) {
    const item = typeof entry === "string" ? { href: entry } : entry;
    for (const path of [item.href, ...(item.match ?? [])]) {
      if (isActivePath(pathname, path) && (!best || path.length > best.length)) {
        best = { href: item.href, length: path.length };
      }
    }
  }
  return best?.href ?? null;
}
