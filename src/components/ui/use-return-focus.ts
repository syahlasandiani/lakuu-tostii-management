"use client";

import * as React from "react";

// Dialog di aplikasi ini dibuka lewat state, tanpa Trigger, sehingga Radix tidak tahu ke mana fokus
// dikembalikan dan fokus jatuh ke <body>. Elemen yang fokus saat dialog dibuka dicatat, lalu
// difokus lagi saat dialog ditutup (bila masih ada di halaman).
export function useReturnFocus({
  onOpenAutoFocus,
  onCloseAutoFocus,
}: {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const previous = React.useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus(event: Event) {
      const active = document.activeElement;
      previous.current = active instanceof HTMLElement && active !== document.body ? active : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event: Event) {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const element = previous.current;
      previous.current = null;
      if (element?.isConnected && !element.hasAttribute("disabled")) {
        event.preventDefault();
        element.focus();
      }
    },
  };
}
