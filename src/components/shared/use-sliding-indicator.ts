"use client";

import { useLayoutEffect, type RefObject } from "react";

type Box = { x: number; y: number; width: number; height: number };

// Posisi terakhir per penanda, supaya penanda yang dipasang ulang setelah pindah halaman
// (misalnya pilihan outlet di halaman beralamat dinamis) tetap bergeser dari tempat sebelumnya.
const lastBox = new Map<string, Box>();

// Penanda yang bergeser ke pilihan aktif (keping segmented control, sorotan menu sidebar), seperti
// di iOS: bergerak dari posisi sekarang ke tujuan, bisa disela, dan mengikuti bila ukuran wadah
// berubah (submenu membuka, sidebar dikecilkan). Pilihan aktif dicari lewat selector; bila tidak
// ada, penanda memudar.
// Wadah diberi data-indicator="on" setelah penanda terpasang; sebelum itu pilihan aktif memakai
// latarnya sendiri, jadi tampilan dari server tetap benar.
export function useSlidingIndicator(
  container: RefObject<HTMLElement | null>,
  indicator: RefObject<HTMLElement | null>,
  // Selector pilihan aktif.
  selector: string,
  // Berubah setiap kali pilihan aktif berganti, bila selector-nya sendiri tetap sama.
  activeKey: string,
  memoryKey?: string,
) {
  useLayoutEffect(() => {
    const root = container.current;
    const mark = indicator.current;
    if (!root || !mark) return;

    function measure(): Box | null {
      const rect = root!.querySelector(selector)?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return null;
      const origin = root!.getBoundingClientRect();
      return {
        x: rect.left - origin.left + root!.scrollLeft,
        y: rect.top - origin.top + root!.scrollTop,
        width: rect.width,
        height: rect.height,
      };
    }

    function apply(box: Box, animate: boolean) {
      mark!.style.setProperty("transition", animate ? "" : "none");
      mark!.style.setProperty("transform", `translate(${box.x}px, ${box.y}px)`);
      mark!.style.setProperty("width", `${box.width}px`);
      mark!.style.setProperty("height", `${box.height}px`);
      mark!.style.setProperty("opacity", "1");
      if (!animate) {
        // Paksa posisi awal tercatat sebelum transisi dinyalakan lagi.
        void mark!.offsetWidth;
        mark!.style.setProperty("transition", "");
      }
    }

    function place(animate: boolean) {
      const box = measure();
      if (!box) {
        mark!.style.setProperty("opacity", "0");
        return;
      }
      apply(box, animate);
      if (memoryKey) lastBox.set(memoryKey, box);
    }

    if (mark.getAttribute("data-placed") === "1") {
      place(true);
    } else {
      const from = memoryKey ? lastBox.get(memoryKey) : undefined;
      if (from) apply(from, false);
      place(Boolean(from));
      // Lewat setAttribute: DOM yang dipegang ref diubah langsung, di luar state React.
      mark.setAttribute("data-placed", "1");
      root.setAttribute("data-indicator", "on");
    }

    // Ukuran wadah berubah (submenu membuka, sidebar menyempit, teks turun baris): ikuti.
    const observer = new ResizeObserver(() => place(true));
    observer.observe(root);
    return () => observer.disconnect();
  }, [container, indicator, selector, activeKey, memoryKey]);
}
