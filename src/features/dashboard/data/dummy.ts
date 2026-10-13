// DATA CONTOH untuk tahap desain tampilan.
import type { SalesChannelKey } from "@/config/sales-channels";
import type { WarehouseSlug } from "@/config/warehouses";

export type CountStatus = "completed" | "in_progress" | "not_started";

export type DashboardData = {
  // Pemasukan tujuh hari terakhir, dari yang paling lama sampai hari ini.
  incomeLast7Days: number[];
  // Pemasukan hari ini per kanal; jumlahnya sama dengan angka terakhir di atas.
  channels: Record<SalesChannelKey, number>;
  expensesToday: number;
  expensesYesterday: number;
  countStatus: CountStatus;
  pendingApprovals: number;
};

const data: Partial<Record<WarehouseSlug, DashboardData>> = {
  tostii: {
    incomeLast7Days: [865000, 912500, 1204000, 978300, 1120500, 1310200, 1038400],
    channels: { cash: 33000, qris: 954000, goFood: 0, grabFood: 0, shopeeFood: 51400 },
    expensesToday: 30000,
    expensesYesterday: 45000,
    countStatus: "not_started",
    pendingApprovals: 2,
  },
  lakuu: {
    incomeLast7Days: [1420000, 1385500, 1610200, 1298000, 1540700, 1722300, 1487600],
    channels: { cash: 212000, qris: 968600, goFood: 142000, grabFood: 96500, shopeeFood: 68500 },
    expensesToday: 85000,
    expensesYesterday: 72000,
    countStatus: "completed",
    pendingApprovals: 1,
  },
};

export function getDummyDashboard(warehouse: WarehouseSlug): DashboardData {
  return data[warehouse] ?? data.tostii!;
}
