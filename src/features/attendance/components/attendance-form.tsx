"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CircleCheck, LogIn, LogOut, MapPin, MapPinOff } from "lucide-react";

import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { clockAction } from "@/features/attendance/actions";
import { formatDateKey } from "@/lib/format";
import type { OwnAttendanceDay } from "@/server/dto/attendance";

type AttendancePanelProps = {
  today: string;
  outletName: string;
  locationReady: boolean;
  radius: number;
  current: OwnAttendanceDay | null;
  history: OwnAttendanceDay[];
  monthHours: number;
};

const formatHours = (hours: number) => `${String(hours).replace(".", ",")} jam`;

// Lokasi HP sekali ambil, akurasi tinggi, tanpa memakai lokasi lama.
function readPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Browser ini tidak bisa membaca lokasi."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 0,
    });
  });
}

function locationErrorMessage(error: unknown) {
  if (
    typeof GeolocationPositionError !== "undefined" &&
    error instanceof GeolocationPositionError
  ) {
    if (error.code === error.PERMISSION_DENIED) {
      return "Izinkan akses lokasi untuk halaman ini di pengaturan browser, lalu coba lagi.";
    }
    if (error.code === error.TIMEOUT) return "Lokasi terlalu lama terbaca. Pastikan GPS menyala.";
    return "Lokasi HP tidak terbaca. Pastikan GPS menyala, lalu coba lagi.";
  }
  return error instanceof Error ? error.message : "Lokasi HP tidak terbaca.";
}

// Absensi lewat tombol: jam dicatat server, hanya bisa di sekitar outlet. Tanpa angka upah.
export function AttendancePanel({
  today,
  outletName,
  locationReady,
  radius,
  current,
  history,
  monthHours,
}: AttendancePanelProps) {
  const [confirmOut, setConfirmOut] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = locating || pending;

  async function clock(kind: "in" | "out") {
    setConfirmOut(false);
    setError(null);
    setLocating(true);
    let position: GeolocationPosition;
    try {
      position = await readPosition();
    } catch (problem) {
      setError(locationErrorMessage(problem));
      setLocating(false);
      return;
    }
    setLocating(false);
    startTransition(async () => {
      const result = await clockAction(kind, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
      });
      if (result.ok)
        toast.success(kind === "in" ? "Absen masuk tercatat." : "Absen pulang tercatat.");
      else setError(result.message);
    });
  }

  return (
    <>
      <SectionCard title={`Hari ini, ${formatDateKey(today)}`}>
        {!locationReady ? (
          <p className="flex items-start gap-fib-1 rounded-lg bg-zinc-100 p-fib-2 text-sm text-zinc-800">
            <MapPinOff className="mt-0.5 size-5 shrink-0" aria-hidden />
            Lokasi {outletName} belum diatur Super Admin, jadi absen belum bisa dipakai.
          </p>
        ) : current?.checkOut ? (
          <p
            role="status"
            className="flex items-start gap-fib-1 rounded-lg bg-emerald-50 p-fib-2 text-sm text-emerald-800"
          >
            <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">
                Masuk {current.checkIn}, pulang {current.checkOut} ({formatHours(current.hours)}).
              </span>
              <span className="text-xs opacity-80">
                Absensi hari ini selesai. Koreksi hanya lewat Super Admin.
              </span>
            </span>
          </p>
        ) : (
          <div className="flex flex-col items-start gap-fib-2">
            {current ? (
              <p role="status" className="text-sm">
                Absen masuk tercatat pukul <span className="font-semibold">{current.checkIn}</span>.
                Tekan Absen pulang saat selesai kerja.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Belum absen hari ini. Jam dicatat otomatis saat tombol ditekan.
              </p>
            )}
            <Button
              className="h-14 w-full px-fib-3 text-base sm:w-auto"
              disabled={busy}
              onClick={() => (current ? setConfirmOut(true) : clock("in"))}
            >
              {current ? <LogOut aria-hidden /> : <LogIn aria-hidden />}
              {locating
                ? "Membaca lokasi..."
                : pending
                  ? "Mencatat..."
                  : current
                    ? "Absen pulang"
                    : "Absen masuk"}
            </Button>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden />
              Hanya bisa dalam {radius} m dari {outletName}. Izinkan akses lokasi saat diminta.
            </p>
          </div>
        )}
        <FormError message={error} />
      </SectionCard>

      <SectionCard
        title="Riwayat bulan ini"
        action={<p className="text-sm text-muted-foreground">Total {formatHours(monthHours)}</p>}
      >
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada absensi bulan ini.</p>
        ) : (
          <ul className="flex flex-col">
            {history.map((row) => (
              <li
                key={row.date}
                className="flex justify-between gap-fib-2 border-b py-fib-1 text-sm last:border-0"
              >
                <span>{formatDateKey(row.date)}</span>
                <span className="text-muted-foreground">
                  {row.checkIn}–{row.checkOut ?? "belum pulang"}
                </span>
                <span className="font-medium">{formatHours(row.hours)}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <AlertDialog open={confirmOut} onOpenChange={setConfirmOut}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Absen pulang sekarang?</AlertDialogTitle>
            <AlertDialogDescription>
              Jam pulang dicatat sekarang dan absensi hari ini terkunci.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Belum</AlertDialogCancel>
            <Button onClick={() => clock("out")}>Ya, pulang</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
