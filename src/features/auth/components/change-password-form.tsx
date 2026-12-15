"use client";

import { useActionState } from "react";

import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { PasswordInput } from "@/components/shared/password-input";
import { Button } from "@/components/ui/button";
import { changePasswordAction } from "@/features/auth/actions";
import { ButtonStatus } from "@/components/shared/button-status";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);

  return (
    <form action={action} className="flex flex-col gap-fib-3">
      {(
        [
          ["currentPassword", "Kata sandi lama", "current-password"],
          ["newPassword", "Kata sandi baru", "new-password"],
          ["confirmPassword", "Ulangi kata sandi baru", "new-password"],
        ] as const
      ).map(([name, label, autoComplete]) => (
        <Field
          key={name}
          label={label}
          htmlFor={name}
          hint={name === "newPassword" ? "Minimal 8 karakter." : undefined}
        >
          <PasswordInput id={name} name={name} autoComplete={autoComplete} required />
        </Field>
      ))}
      <FormError message={state && !state.ok ? state.message : null} />
      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
        <ButtonStatus pending={pending}>Simpan kata sandi</ButtonStatus>
      </Button>
    </form>
  );
}
