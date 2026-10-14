import { getCurrentUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { readReceipt } from "@/server/storage/receipts";

// Foto nota hanya bisa dibuka Super Admin, lewat server. Alamat file asli tidak pernah dikirim ke browser.
export async function GET(_request: Request, { params }: RouteContext<"/api/receipts/[id]">) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin") {
    return new Response("Anda tidak punya akses untuk tindakan ini.", { status: 403 });
  }
  const receiptId = Number((await params).id);
  if (!Number.isInteger(receiptId)) return new Response("Tidak ditemukan.", { status: 404 });

  const receipt = await db.purchaseReceipt.findUnique({
    where: { id: receiptId },
    select: { fileId: true, fileName: true },
  });
  const file = receipt ? await readReceipt(receipt.fileId) : null;
  if (!receipt || !file) return new Response("Tidak ditemukan.", { status: 404 });

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(receipt.fileName)}"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
