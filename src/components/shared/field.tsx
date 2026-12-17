import { FieldErrorMessage } from "@/components/shared/required-fields";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// Label di atas isian, dengan keterangan kecil opsional di bawahnya. Di dalam formulir yang memakai
// useRequiredFields, pesan kolom wajib yang kosong muncul di bawahnya; requiredMessage mengganti
// pesan bawaan "Isi …" atau "Pilih …".
export function Field({
  label,
  htmlFor,
  hint,
  requiredMessage,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: React.ReactNode;
  requiredMessage?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-fib-1", className)}
      data-field={htmlFor}
      data-label={label}
      data-required-message={requiredMessage}
    >
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldErrorMessage id={htmlFor} />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
