import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Penyimpanan foto nota. Database hanya menyimpan ID file dan nama file (briefing: Unggah nota).
// Mode "local" menyimpan di folder storage/ untuk pengembangan. Mode "drive" (Google Drive)
// menunggu keputusan jenis akun Google client, jadi belum tersedia.

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const mimeByExtension = Object.fromEntries(
  Object.entries(allowedTypes).map(([mime, extension]) => [extension, mime]),
);

const root = path.join(process.cwd(), "storage", "receipts");

export function isAllowedReceipt(file: File) {
  return file.size > 0 && file.size <= RECEIPT_MAX_BYTES && file.type in allowedTypes;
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
  const extension = allowedTypes[file.type];
  const fileId = `${month}/${randomUUID()}.${extension}`;
  await mkdir(path.join(root, month), { recursive: true });
  await writeFile(path.join(root, fileId), Buffer.from(await file.arrayBuffer()));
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
