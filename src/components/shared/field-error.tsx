// Galat satu kolom formulir: pesan kecil merah di bawah kolom, dan atribut untuk kolomnya
// (aria-invalid dan aria-describedby) supaya bingkainya merah dan pembaca layar membacakannya.
export const invalidProps = (message: string | undefined, id: string) =>
  message ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};

export function FieldError({ id, message }: { id: string; message: string | undefined }) {
  return message ? (
    <p id={`${id}-error`} className="text-xs text-destructive">
      {message}
    </p>
  ) : null;
}
