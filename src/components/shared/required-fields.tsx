"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

// Pemeriksaan kolom wajib dengan gaya aplikasi, pengganti gelembung bawaan browser: semua kolom
// wajib yang kosong ditandai sekaligus dengan pesan di bawahnya, lalu fokus pindah ke kolom pertama.
// Kolom dikenali dari pembungkus <Field> (data-field) yang berisi elemen [required]; untuk pilihan
// buatan sendiri, elemen itu adalah <select> tersembunyi di dalamnya.
const FieldErrorsContext = createContext<Record<string, string>>({});

export function FieldErrorMessage({ id }: { id: string }) {
  const message = useContext(FieldErrorsContext)[id];
  return message ? (
    <p id={`${id}-error`} className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}

function messageFor(
  wrapper: HTMLElement,
  control: HTMLElement,
  input: HTMLInputElement | HTMLSelectElement,
) {
  const label = wrapper.dataset.label ?? "";
  const lower = label.charAt(0).toLowerCase() + label.slice(1);
  if (input.value.trim() === "") {
    return (
      wrapper.dataset.requiredMessage ??
      `${control.tagName === "BUTTON" ? "Pilih" : "Isi"} ${lower}.`
    );
  }
  if (input instanceof HTMLInputElement && input.validity.typeMismatch && input.type === "email") {
    return "Alamat email belum lengkap.";
  }
  return null;
}

export function useRequiredFields() {
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Tanda merah dan keterangan untuk pembaca layar dipasang langsung pada kolomnya, karena isi
  // <Field> bisa berupa komponen apa saja.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    for (const wrapper of form.querySelectorAll<HTMLElement>("[data-field]")) {
      const id = wrapper.dataset.field!;
      const control = document.getElementById(id);
      if (!control) continue;
      if (errors[id]) {
        control.setAttribute("aria-invalid", "true");
        control.setAttribute("aria-describedby", `${id}-error`);
        control.dataset.requiredInvalid = "";
      } else if (control.dataset.requiredInvalid !== undefined) {
        control.removeAttribute("aria-invalid");
        control.removeAttribute("aria-describedby");
        delete control.dataset.requiredInvalid;
      }
    }
  }, [errors]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const found: Record<string, string> = {};
    let first: HTMLElement | null = null;
    for (const wrapper of event.currentTarget.querySelectorAll<HTMLElement>("[data-field]")) {
      const id = wrapper.dataset.field!;
      const control = document.getElementById(id);
      const input = wrapper.querySelector<HTMLInputElement | HTMLSelectElement>(
        "input[required], select[required]",
      );
      if (!control || !input || input.disabled || control.hasAttribute("disabled")) continue;
      const message = messageFor(wrapper, control, input);
      if (!message) continue;
      found[id] = message;
      first ??= control;
    }
    setErrors(found);
    if (first) {
      // Formulir tidak dikirim; isian yang sudah ada tetap.
      event.preventDefault();
      first.focus();
    }
  }

  // Pesan sebuah kolom hilang begitu kolom itu diubah.
  function onChange(event: FormEvent<HTMLFormElement>) {
    const id = (event.target as Element).closest<HTMLElement>("[data-field]")?.dataset.field;
    if (!id || !errors[id]) return;
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)),
    );
  }

  return { errors, formProps: { ref: formRef, noValidate: true, onSubmit, onChange } };
}

export function FieldErrorsProvider({
  errors,
  children,
}: {
  errors: Record<string, string>;
  children: ReactNode;
}) {
  return <FieldErrorsContext value={errors}>{children}</FieldErrorsContext>;
}
