"use client";

import { useEffect, useSyncExternalStore } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { SIDEBAR_STORAGE_KEY } from "@/lib/sidebar";

// Status sidebar dibaca dari atribut data-sidebar pada <html> (diisi skrip awal di layout akar).
const CHANGE_EVENT = "sidebar-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

const isCollapsed = () => document.documentElement.dataset.sidebar === "collapsed";

// Server selalu menganggap sidebar lebar; tampilannya sudah diatur CSS sebelum React berjalan.
export function useSidebarCollapsed() {
  return useSyncExternalStore(subscribe, isCollapsed, () => false);
}

function setCollapsed(collapsed: boolean) {
  const root = document.documentElement;
  if (collapsed) root.dataset.sidebar = "collapsed";
  else delete root.dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "collapsed" : "expanded");
  } catch {
    // Penyimpanan browser bisa ditolak (mode privat); pilihan tetap berlaku sampai halaman ditutup.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// Tombol kecilkan/lebarkan sidebar (laptop). Pintasan keyboard: Ctrl+B atau ⌘B.
export function SidebarToggle({ controls }: { controls: string }) {
  const collapsed = useSidebarCollapsed();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Isian otomatis Chrome (kata sandi tersimpan) mengirim keydown tanpa event.key.
      if (typeof event.key !== "string") return;
      if (event.key.toLowerCase() !== "b" || !(event.ctrlKey || event.metaKey)) return;
      // Jangan mengganggu Ctrl+B (tebal) di dalam kolom isian.
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      event.preventDefault();
      setCollapsed(!isCollapsed());
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const label = collapsed ? "Lebarkan menu" : "Kecilkan menu";
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={() => setCollapsed(!collapsed)}
      aria-label={label}
      aria-expanded={!collapsed}
      aria-controls={controls}
      title={`${label} (Ctrl+B)`}
      className="flex size-10 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/70 transition-colors outline-none hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring/50"
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
