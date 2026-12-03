"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

// Membuka dialog cetak peramban (pilih printer, atau "Simpan sebagai PDF").
export function PrintButton() {
  return (
    <Button className="h-11 px-fib-3" onClick={() => window.print()}>
      <Printer aria-hidden />
      Cetak
    </Button>
  );
}
