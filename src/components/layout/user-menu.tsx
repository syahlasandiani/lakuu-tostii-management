"use client";

import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import Link from "next/link";

import { useSidebarCollapsed } from "@/components/layout/sidebar-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logoutAction } from "@/features/auth/actions";
import { nameInitials } from "@/lib/person-name";

export type UserMenuUser = { name: string; subtitle: string };

type UserMenuProps = {
  user: UserMenuUser;
};

// Kartu profil di pojok kiri bawah sidebar.
export function UserMenu({ user }: UserMenuProps) {
  // Sidebar yang dikecilkan: menu pengguna dibuka ke kanan, di samping bulatan profil.
  const collapsed = useSidebarCollapsed();
  // Di sidebar marun, bulatan profil krem bertulisan marun.
  const avatar = (
    <Avatar className="size-10">
      <AvatarFallback
        // Inisial hanya hiasan; nama lengkap sudah ada di label tombol.
        aria-hidden
        className="bg-sidebar-accent text-xs font-medium text-sidebar-accent-foreground"
      >
        {nameInitials(user.name)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="-mx-fib-1 flex w-[calc(100%+1rem)] items-center gap-fib-2 overflow-hidden rounded-lg p-fib-1 text-left transition-colors outline-none hover:bg-sidebar-foreground/10 focus-visible:ring-2 focus-visible:ring-sidebar-ring/50"
        >
          {/* Jarak kiri tetap, jadi foto profil tidak bergeser saat sidebar dikecilkan. */}
          {avatar}
          <span className="flex min-w-0 flex-1 flex-col leading-tight whitespace-nowrap transition-opacity duration-200 ease-out collapsed:opacity-0">
            <span className="truncate text-sm font-semibold">{user.name}</span>
            <span className="truncate text-xs text-sidebar-foreground/65">{user.subtitle}</span>
          </span>
          <span className="sr-only">, menu pengguna</span>
          <ChevronDown
            className="size-4 shrink-0 text-sidebar-foreground/65 transition-opacity duration-200 ease-out collapsed:opacity-0"
            aria-hidden
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        side={collapsed ? "right" : "bottom"}
        sideOffset={collapsed ? 8 : 4}
        className="w-56"
      >
        <DropdownMenuLabel>
          <p className="text-sm font-medium text-foreground">{user.name}</p>
          <p className="text-xs font-normal text-muted-foreground">{user.subtitle}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/change-password">
            <KeyRound aria-hidden />
            Ganti kata sandi
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <form action={logoutAction} className="w-full">
            <button type="submit" className="flex w-full items-center gap-2">
              <LogOut className="size-4" aria-hidden />
              Keluar
            </button>
          </form>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
