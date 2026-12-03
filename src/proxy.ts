import { NextResponse, type NextRequest } from "next/server";

// Pemeriksaan cepat saja: tanpa cookie sesi, halaman yang butuh login dialihkan ke /login.
// Pemeriksaan sebenarnya (sesi sah, peran, akun aktif) ada di server/auth/current-user.ts.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("lt_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/super/:path*", "/outlet/:path*", "/delivery-notes/:path*", "/change-password"],
};
