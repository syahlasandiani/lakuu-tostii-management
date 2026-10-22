"use client";

import Form from "next/form";

type AutoSubmitFormProps = {
  // Halaman tujuan; isian dikirim sebagai parameter alamat.
  action: string;
  className?: string;
  children: React.ReactNode;
};

// Saringan tanpa tombol Tampilkan (spesifikasi 5.5): berlaku begitu pilihan, tanggal, atau bulan
// berubah, dan tersimpan di alamat halaman. Hanya untuk pilihan, bukan kolom ketik.
export function AutoSubmitForm({ action, className, children }: AutoSubmitFormProps) {
  return (
    <Form
      action={action}
      replace
      scroll={false}
      className={className}
      onChange={(event) => event.currentTarget.requestSubmit()}
    >
      {children}
    </Form>
  );
}
