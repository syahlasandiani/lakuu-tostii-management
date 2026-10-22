import { Suspense } from "react";
import type { Metadata } from "next";

import { OutletHome } from "@/features/outlet/components/outlet-home";

export const metadata: Metadata = { title: "Dashboard" };

export default function OutletHomePage() {
  return (
    <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-black/5" aria-hidden />}>
      <OutletHome />
    </Suspense>
  );
}
