// Rumus keuangan yang dipindahkan dari spreadsheet lama "SEPT BAHAN LAKUU".
// Semua perhitungan memakai Decimal supaya tidak ada galat pembulatan; hasil dibulatkan ke rupiah.
// Sumber tiap rumus ditulis di atas fungsinya (nama tab dan kolom di spreadsheet).
import { Prisma } from "@/generated/prisma/client";

type Amount = string | number | Prisma.Decimal;

const D = (value: Amount) => new Prisma.Decimal(value);
const sum = (values: Amount[]) => values.reduce<Prisma.Decimal>((total, v) => total.add(v), D(0));
const rupiah = (value: Prisma.Decimal) => value.toDecimalPlaces(0).toFixed(0);

// Tab OMZET per outlet: TOTAL = TUNAI + QRIS, SALDO TUNAI = TUNAI − PENGELUARAN.
// Sistem baru menambah transfer dan online ke total; pengeluaran adalah belanja kecil
// yang dibayar dari laci kas outlet hari itu (misalnya es batu).
export function dailyRevenueSummary(input: {
  cash: Amount;
  qris: Amount;
  transfer?: Amount;
  online?: Amount;
  cashExpense?: Amount;
}) {
  const total = sum([input.cash, input.qris, input.transfer ?? 0, input.online ?? 0]);
  return {
    total: rupiah(total),
    cashBalance: rupiah(D(input.cash).sub(input.cashExpense ?? 0)),
  };
}

// Tab stok bulanan (kolom JUMLAH = TOTAL × HARGA) dan RUGI LABA (Harga Pokok Penjualan).
// HPP outlet sebulan = jumlah pemakaian tiap barang × harganya. Di sistem baru pemakaian
// dihitung dari buku mutasi (stok awal + masuk − sisa fisik), bukan dicatat manual per hari.
export function costOfGoodsSold(lines: { quantity: Amount; pricePerUnit: Amount }[]) {
  const values = lines.map((line) => D(line.quantity).mul(line.pricePerUnit));
  return { lines: values.map(rupiah), total: rupiah(sum(values)) };
}

// Tab RUGI LABA per outlet per bulan:
//   Jumlah Pendapatan Usaha = Tunai + QRIS
//   LABA KOTOR             = Pendapatan − HPP
//   LABA/(RUGI) BERSIH     = Laba kotor − Jumlah biaya operasional
//   Bagian Principal       = Laba dibagikan ÷ 2 (Fasya dan Ninuk)
// Catatan: spreadsheet Agustus dan September salah mengurangkan biaya dari HPP, bukan dari
// laba kotor. Fungsi ini memakai rumus yang benar.
export function profitAndLoss(input: {
  revenue: Amount[];
  costOfGoodsSold: Amount;
  operatingExpenses: Amount[];
  partnerCount?: number;
}) {
  const revenue = sum(input.revenue);
  const grossProfit = revenue.sub(input.costOfGoodsSold);
  const operatingExpenses = sum(input.operatingExpenses);
  const netProfit = grossProfit.sub(operatingExpenses);
  return {
    revenue: rupiah(revenue),
    costOfGoodsSold: rupiah(D(input.costOfGoodsSold)),
    grossProfit: rupiah(grossProfit),
    operatingExpenses: rupiah(operatingExpenses),
    netProfit: rupiah(netProfit),
    sharePerPartner: rupiah(netProfit.div(input.partnerCount ?? 2)),
    // Rasio HPP terhadap pendapatan (RUGI LABA kolom N129/G168), dalam persen.
    costRatioPercent: revenue.isZero()
      ? null
      : D(input.costOfGoodsSold).div(revenue).mul(100).toDecimalPlaces(1).toFixed(1),
  };
}

// Sheet7 dan RUGI LABA bagian "BU NINUK"/"FASYA": uang yang diterima pemilik di akhir bulan
// = bagian laba + semua yang ia talangi (bahan, listrik, dll.) − yang sudah ia ambil lebih dulu.
export function partnerSettlement(input: {
  profitShare: Amount;
  advanced: Amount[];
  withdrawn?: Amount[];
}) {
  return rupiah(
    D(input.profitShare)
      .add(sum(input.advanced))
      .sub(sum(input.withdrawn ?? [])),
  );
}

// Tab gaji: jam kerja per hari = jam pulang − jam masuk (17 − 7,5 = 9,5 jam);
// gaji = total jam × tarif per jam; total gaji = gaji + jumlah insentif harian.
// Jam ditulis "HH:MM". Modul gaji masih menunggu konfirmasi client.
export function wage(input: {
  shifts: { start: string; end: string }[];
  hourlyRate: Amount;
  incentives?: Amount[];
}) {
  const hours = sum(input.shifts.map((shift) => D(toHours(shift.end)).sub(toHours(shift.start))));
  const base = hours.mul(input.hourlyRate);
  const incentives = sum(input.incentives ?? []);
  return {
    hours: hours.toString(),
    base: rupiah(base),
    incentives: rupiah(incentives),
    total: rupiah(base.add(incentives)),
  };
}

function toHours(clock: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match || Number(match[2]) >= 60) throw new Error(`Jam tidak valid: ${clock}`);
  return D(match[1]).add(D(match[2]).div(60));
}

// Banyak sel stok menulis "330/500": isi yang dipakai dibagi isi satu kemasan.
// Hasilnya jumlah kemasan dengan tiga desimal, sama seperti kolom jumlah stok.
export function toPackQuantity(amount: Amount, packSize: Amount) {
  if (D(packSize).lte(0)) throw new Error("Isi kemasan harus lebih dari 0.");
  return D(amount).div(packSize).toDecimalPlaces(3).toString();
}
