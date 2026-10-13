import { cn } from "@/lib/utils";

type SwitchFieldProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
};

// Sakelar hidup/mati dengan label di sebelahnya.
export function SwitchField({ label, checked, onChange, className }: SwitchFieldProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex h-11 items-center justify-between gap-fib-2 text-sm font-medium whitespace-nowrap",
        className,
      )}
    >
      {label}
      <span
        className={cn(
          "flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
          checked ? "bg-primary" : "bg-input",
        )}
        aria-hidden
      >
        <span
          className={cn(
            "size-5 rounded-full bg-card shadow-sm transition-transform",
            checked && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}
