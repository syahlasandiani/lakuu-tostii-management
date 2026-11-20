import { Suspense } from "react";
import type { Metadata } from "next";

import { PageSkeleton } from "@/components/shared/page-skeleton";
import { AccountsView } from "@/features/master/components/accounts-view";
import { requirePageUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { getAccounts } from "@/server/services/master-queries";

export const metadata: Metadata = { title: "Akun" };

// Akun admin outlet dan akun Super Admin.
async function Accounts() {
  const user = await requirePageUser("super_admin");
  const data = await getAccounts(db, user);
  return <AccountsView {...data} currentUserId={user.userId} />;
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Accounts />
    </Suspense>
  );
}
