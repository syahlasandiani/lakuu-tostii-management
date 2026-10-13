// Menu dianggap aktif di halamannya sendiri dan di semua halaman di bawahnya.
export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
