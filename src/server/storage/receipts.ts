import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Penyimpanan foto nota. Database hanya menyimpan ID file dan nama file (briefing: Unggah nota).
// Mode "local" menyimpan di folder storage/ untuk pengembangan. Mode "drive" (Google Drive)
// menunggu keputusan jenis akun Google client, jadi belum tersedia.

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

const mimeByExtension: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  // Hanya untuk membaca nota lama; unggahan baru tidak menerima PDF.
  pdf: "application/pdf",
};

// Jenis file ditentukan dari isi (tanda tangan byte awal), bukan dari nama atau tipe kiriman browser.
export function detectReceiptType(bytes: Uint8Array): "jpg" | "png" | "webp" | null {
  const starts = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (starts([0xff, 0xd8, 0xff])) return "jpg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  return null;
}

const root = path.join(process.cwd(), "storage", "receipts");

export async function isAllowedReceipt(file: File) {
  if (file.size === 0 || file.size > RECEIPT_MAX_BYTES) return false;
  return detectReceiptType(new Uint8Array(await file.slice(0, 12).arrayBuffer())) !== null;
}

function driver() {
  const mode = process.env.RECEIPT_STORAGE ?? "local";
  if (mode !== "local") {
    throw new Error(`Penyimpanan nota "${mode}" belum tersedia. Pakai RECEIPT_STORAGE="local".`);
  }
}

// Menyimpan file ke folder per bulan, misalnya storage/receipts/2026-10/<uuid>.jpg.
export async function saveReceipt(file: File, month: string) {
  driver();
  const data = Buffer.from(await file.arrayBuffer());
  const extension = detectReceiptType(data);
  if (!extension)
    throw new Error("File nota tidak dikenali; periksa dengan isAllowedReceipt dulu.");
  const fileId = `${month}/${randomUUID()}.${extension}`;
  await mkdir(path.join(root, month), { recursive: true });
  await writeFile(path.join(root, fileId), data);
  return { fileId, fileName: file.name || `nota.${extension}` };
}

// ID file berasal dari database, tetapi tetap diperiksa supaya tidak bisa keluar dari folder nota.
export async function readReceipt(fileId: string) {
  driver();
  if (!/^\d{4}-\d{2}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(fileId)) return null;
  try {
    const data = await readFile(path.join(root, fileId));
    const extension = fileId.split(".").pop()!;
    return { data, contentType: mimeByExtension[extension] };
  } catch {
    return null;
  }
}
