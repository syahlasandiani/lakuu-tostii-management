import Link from "next/link";
import { ChevronDown, LogOut } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Data contoh sampai login tersedia.
const placeholderUser = {
  name: "Super Admin",
  warehouse: "Gudang Pusat",
  initials: "SA",
};

type UserMenuProps = {
  // "sidebar": di bawah sidebar (laptop). "avatar": bulatan di header (HP).
  variant: "sidebar" | "avatar";
};

export function UserMenu({ variant }: UserMenuProps) {
  const user = placeholderUser;

  const avatar = (
    <Avatar className="size-10">
      <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
        {user.initials}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "sidebar" ? (
          <button
            type="button"
            className="flex w-full items-center gap-fib-2 rounded-lg p-fib-1 text-left transition-colors hover:bg-black/[0.03]"
          >
            {avatar}
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-sm font-semibold">{user.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {user.warehouse}
              </span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Menu pengguna: ${user.name}`}
            className="rounded-full"
          >
            {avatar}
          </button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={variant === "sidebar" ? "start" : "end"}
        side={variant === "sidebar" ? "top" : "bottom"}
        className="w-56"
      >
        <DropdownMenuLabel>
          <p className="text-sm font-medium text-foreground">{user.name}</p>
          <p className="text-xs font-normal text-muted-foreground">
            {user.warehouse}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/login">
            <LogOut aria-hidden />
            Keluar
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
