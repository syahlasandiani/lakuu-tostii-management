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

export type UserMenuUser = { name: string; subtitle: string };

type UserMenuProps = {
  user: UserMenuUser;
  // "sidebar": kartu di pojok kiri bawah sidebar (laptop). "avatar": bulatan di header (HP).
  variant: "sidebar" | "avatar";
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function UserMenu({ user, variant }: UserMenuProps) {
  // Sidebar yang dikecilkan: menu pengguna dibuka ke kanan, di samping bulatan profil.
  const collapsed = useSidebarCollapsed() && variant === "sidebar";
  const avatar = (
    <Avatar className="size-10">
      <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            aria-label={`Menu pengguna: ${user.name}`}
            className="flex w-full items-center gap-fib-2 rounded-lg p-fib-1 text-left transition-colors outline-none hover:bg-black/[0.03] focus-visible:ring-2 focus-visible:ring-primary/30 collapsed:justify-center collapsed:p-0"
          >
            {avatar}
            <span className="flex min-w-0 flex-1 flex-col leading-tight collapsed:hidden">
              <span className="truncate text-sm font-semibold">{user.name}</span>
              <span className="truncate text-xs text-muted-foreground">{user.subtitle}</span>
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-muted-foreground collapsed:hidden"
              aria-hidden
            />
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Menu pengguna: ${user.name}`}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {avatar}
          </button>
        )}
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
