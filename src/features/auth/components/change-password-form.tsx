"use client";

import { useActionState } from "react";

import { FormError } from "@/components/shared/form-error";
import { PasswordInput } from "@/components/shared/password-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { changePasswordAction } from "@/features/auth/actions";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);

  return (
    <form action={action} className="flex flex-col gap-fib-3">
      {(
        [
          ["currentPassword", "Kata sandi saat ini", "current-password"],
          ["newPassword", "Kata sandi baru (minimal 8 karakter)", "new-password"],
          ["confirmPassword", "Ulangi kata sandi baru", "new-password"],
        ] as const
      ).map(([name, label, autoComplete]) => (
        <div key={name} className="flex flex-col gap-fib-1">
          <Label htmlFor={name}>{label}</Label>
          <PasswordInput id={name} name={name} autoComplete={autoComplete} required />
        </div>
      ))}
      <FormError message={state && !state.ok ? state.message : null} />
      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
        {pending ? "Menyimpan..." : "Simpan kata sandi"}
      </Button>
    </form>
  );
}
