import "server-only";

import { Prisma, type Unit } from "@/generated/prisma/client";
import { BusinessError } from "@/server/errors";

// Aturan jumlah yang sama untuk semua dokumen stok: angka valid, paling banyak 3 desimal,
// lebih dari 0 (atau boleh 0 untuk sisa fisik), dan bilangan bulat untuk barang bersatuan pcs.
export function assertQuantity(
  item: { name: string; unit: Unit },
  quantity: string,
  { allowZero = false } = {},
) {
  let value: Prisma.Decimal;
  try {
    value = new Prisma.Decimal(quantity);
  } catch {
    throw new BusinessError("INVALID_QUANTITY");
  }
  if (value.isNaN()) throw new BusinessError("INVALID_QUANTITY");
  if (value.decimalPlaces() > 3) {
    throw new BusinessError("INVALID_QUANTITY", "Jumlah paling banyak 3 angka di belakang koma.");
  }
  if (allowZero ? value.isNegative() : !value.greaterThan(0)) {
    throw new BusinessError("INVALID_QUANTITY");
  }
  if (item.unit === "pcs" && !value.isInteger()) {
    throw new BusinessError(
      "QUANTITY_MUST_BE_WHOLE",
      `Jumlah ${item.name} harus bilangan bulat karena satuannya pcs.`,
    );
  }
}
