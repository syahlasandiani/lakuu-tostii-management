"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Bell, CircleCheck } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toBellItems, type ActionItem } from "@/features/dashboard/lib/attention";
import { cn } from "@/lib/utils";
import type { AttentionItem } from "@/server/services/attention";

// Satu baris lonceng: ikon bulat, judul, dan rincian kecil, menuju halaman urusannya. Kabar memakai
// ikon abu karena tidak menuntut tindakan.
function BellRow({ item, news }: { item: ActionItem; news?: boolean }) {
  return (
    <DropdownMenuItem asChild className="items-start gap-fib-2 px-fib-2 py-fib-1">
      <Link href={item.href}>
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full",
            news
              ? "bg-surface text-muted-foreground"
              : item.tone === "urgent"
                ? "bg-destructive/10 text-destructive"
                : "bg-warning-strong/20 text-warning",
          )}
          aria-hidden
        >
          <item.icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-medium whitespace-normal">{item.title}</span>
          {item.detail ? (
            <span className="text-xs text-muted-foreground">{item.detail}</span>
          ) : null}
        </span>
      </Link>
    </DropdownMenuItem>
  );
}

// Lonceng di bilah atas: hal yang perlu ditindaklanjuti (angka di lonceng hanya menghitung ini),
// lalu kabar terbaru di bawahnya.
export function NotificationBell({ items }: { items: AttentionItem[] }) {
  const { actions, news } = toBellItems(items);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={
            actions.length > 0
              ? `Notifikasi, ${actions.length} perlu ditindaklanjuti`
              : "Notifikasi"
          }
          className="relative flex size-11 items-center justify-center rounded-lg border bg-card text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <Bell className="size-5" aria-hidden />
          {actions.length > 0 ? (
            <span
              className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-medium text-primary-foreground"
              aria-hidden
            >
              {actions.length}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96 p-1">
        <DropdownMenuLabel className="px-fib-2 py-fib-1 text-sm font-semibold text-foreground">
          Perlu Ditindaklanjuti
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {actions.length === 0 ? (
          <p className="flex items-center gap-fib-1 px-fib-2 py-fib-2 text-sm text-muted-foreground">
            <CircleCheck className="size-4 text-success" aria-hidden />
            Semua rekap, kiriman, dan permintaan sudah beres.
          </p>
        ) : (
          actions.map((item) => <BellRow key={item.key} item={item} />)
        )}
        {news.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-fib-2 py-fib-1 text-sm font-semibold text-foreground">
              Kabar terbaru
            </DropdownMenuLabel>
            {news.map((item) => (
              <BellRow key={item.key} item={item} news />
            ))}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Mencari tempat lonceng di baris judul halaman. Judul bisa muncul belakangan (dimuat bertahap)
// dan berganti saat pindah halaman, jadi perubahan halaman diamati terus. Hanya tempat yang sudah
// terhidrasi (data-ready) yang dipakai; lihat HeaderSlot.
function subscribeSlot(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-ready"],
  });
  return () => observer.disconnect();
}
const findSlot = () => document.querySelector<HTMLElement>("[data-header-slot][data-ready]");

// Laptop: lonceng di ujung kanan baris judul halaman, sejajar dengan tombol halaman itu.
export function NotificationBellSlot({ items }: { items: AttentionItem[] }) {
  // Snapshot server null, jadi portal baru dipasang setelah hidrasi.
  const slot = useSyncExternalStore(subscribeSlot, findSlot, () => null);
  if (!slot) return null;
  return createPortal(<NotificationBell items={items} />, slot);
}
