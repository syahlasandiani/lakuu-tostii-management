// Memperkecil foto nota di browser sebelum diunggah: sisi terpanjang 1600 piksel, JPEG kualitas 0,8.
// File selain gambar dikirim apa adanya dan ditolak server.
const MAX_SIDE = 1600;

export async function compressReceipt(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.8),
    );
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, "") || "nota";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } catch {
    // Format yang tidak bisa dibaca browser (misalnya HEIC di Chrome) dikirim apa adanya.
    return file;
  }
}
