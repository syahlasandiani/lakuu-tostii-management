"use client";

import { useActionState } from "react";

import { FormError } from "@/components/shared/form-error";
import { PasswordInput } from "@/components/shared/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction } from "@/features/auth/actions";
import { ButtonStatus } from "@/components/shared/button-status";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <form action={action} className="flex flex-col gap-fib-3">
      <div className="flex flex-col gap-fib-1">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nama@email.com"
          required
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-fib-1">
        <Label htmlFor="password">Kata sandi</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          placeholder="Masukkan kata sandi"
          required
        />
      </div>
      <FormError message={state && !state.ok ? state.message : null} />
      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
        <ButtonStatus pending={pending} pendingLabel="Memeriksa...">
          Masuk
        </ButtonStatus>
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Lupa kata sandi? Hubungi Super Admin.
      </p>
    </form>
  );
}
