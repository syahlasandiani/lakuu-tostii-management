import type { Metadata } from "next";
import { Wallet } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Pemasukan" };

export default function OutletRevenuePage() {
  return (
    <>
      <PageHeader title="Pemasukan harian" />
      <EmptyState
        icon={Wallet}
        title="Segera hadir"
        description="Form pemasukan harian (tunai, QRIS, transfer, online) dibuat di Milestone 6."
      />
    </>
  );
}
