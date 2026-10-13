import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

type NativeSelectProps = React.ComponentProps<"select"> & {
  // Kelas untuk pembungkus, misalnya lebar.
  wrapperClassName?: string;
};

// <select> bawaan browser dengan tampilan yang disamakan dengan kolom isian lain.
// Panah bawaan diganti ikon sendiri supaya jaraknya dari tepi konsisten di semua browser.
export function NativeSelect({
  className,
  wrapperClassName,
  children,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <select
        className={cn(
          "h-11 w-full appearance-none truncate rounded-lg border border-input bg-card pr-10 pl-fib-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  );
}
