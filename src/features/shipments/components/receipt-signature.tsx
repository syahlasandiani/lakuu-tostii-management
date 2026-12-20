"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eraser, PenLine } from "lucide-react";
import { toast } from "sonner";

import { ButtonStatus } from "@/components/shared/button-status";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signShipmentReceiptAction } from "@/features/shipments/actions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

// Kotak tanda tangan: digambar dengan tetikus atau layar sentuh. Coretan disimpan sebagai PNG.
// who: siapa yang menandatangani (untuk pembaca layar); className mengatur tinggi kotak.
export function SignaturePad({
  onChange,
  who = "penerima",
  className,
}: {
  onChange: (dataUrl: string | null) => void;
  who?: string;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);

  // Ukuran kanvas mengikuti lebar kotak dan kepadatan layar, supaya garis tidak buram.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = element.getBoundingClientRect();
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    const context = element.getContext("2d");
    if (!context) return;
    context.scale(ratio, ratio);
    context.lineWidth = 2.2;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#1c1917";
  }, []);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const { x, y } = point(event);
    context.beginPath();
    context.moveTo(x, y);
    // Titik kecil, supaya ketukan tanpa geser tetap terlihat.
    context.lineTo(x + 0.1, y + 0.1);
    context.stroke();
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const { x, y } = point(event);
    context.lineTo(x, y);
    context.stroke();
  }

  function end() {
    if (!drawing.current || !canvas.current) return;
    drawing.current = false;
    setEmpty(false);
    onChange(canvas.current.toDataURL("image/png"));
  }

  function clear() {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    context.clearRect(0, 0, element.width, element.height);
    setEmpty(true);
    onChange(null);
  }

  return (
    <div className="flex flex-col gap-fib-1">
      <div className="relative">
        <canvas
          ref={canvas}
          aria-label={`Kotak tanda tangan ${who}`}
          className={cn(
            "h-40 w-full touch-none rounded-lg border border-dashed border-input bg-white",
            className,
          )}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
        />
        {empty ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
            <PenLine className="size-4" aria-hidden />
            Tanda tangan di sini
          </span>
        ) : null}
      </div>
      <Button
        type="button"
        variant="outline"
        className="h-10 w-fit"
        onClick={clear}
        disabled={empty}
      >
        <Eraser aria-hidden />
        Ulangi
      </Button>
    </div>
  );
}

// Arsip penerimaan yang sudah tersimpan: nama, tanda tangan, dan waktunya.
export function ReceiverArchiveCard({
  receiver,
}: {
  receiver: { name: string; signature: string; signedAt: Date };
}) {
  return (
    <SectionCard title="Tanda tangan penerima">
      <div className="flex flex-col gap-fib-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- gambar data URL dari arsip */}
        <img
          src={receiver.signature}
          alt={`Tanda tangan ${receiver.name}`}
          className="h-28 w-full max-w-sm rounded-lg border bg-white object-contain"
        />
        <p className="font-medium">{receiver.name}</p>
        <p className="text-xs text-muted-foreground">
          Ditandatangani {formatDateTime(receiver.signedAt)}
        </p>
      </div>
    </SectionCard>
  );
}

// Untuk kiriman lama yang diterima sebelum tanda tangan menjadi bagian dari Diterima: nama orang
// yang menerima barang dan tanda tangannya. Kiriman baru menyimpannya langsung saat Diterima.
export function ReceiptSignatureForm({ shipmentId }: { shipmentId: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    setError(null);
    if (name.trim().length < 2) return setError("Isi nama penerima.");
    if (!signature) return setError("Tanda tangani dulu di kotak yang tersedia.");
    startTransition(async () => {
      const result = await signShipmentReceiptAction(shipmentId, name, signature);
      if (result.ok) {
        toast.success("Tanda tangan penerima tersimpan.");
        router.refresh();
      } else setError(result.message);
    });
  }

  return (
    <SectionCard title="Tanda tangan penerima">
      <Field label="Nama penerima" htmlFor="receiver-name" className="max-w-sm">
        <Input
          id="receiver-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          maxLength={80}
          className="h-11"
        />
      </Field>
      <SignaturePad onChange={setSignature} />
      <p className="text-xs text-muted-foreground">
        Setelah disimpan, nama dan tanda tangan menjadi arsip dan tidak bisa diubah.
      </p>
      <FormError message={error} />
      <Button className="h-12 self-end px-fib-4 text-base" disabled={pending} onClick={save}>
        <ButtonStatus pending={pending}>Simpan tanda tangan</ButtonStatus>
      </Button>
    </SectionCard>
  );
}
