"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  CalendarClock,
  CircleCheck,
  HelpCircle,
  Laptop,
  LogIn,
  LogOut,
  MapPin,
  MapPinOff,
  Smartphone,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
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
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

// Lokasi HP/Laptop: coba akurasi tinggi lebih dulu (HP dengan GPS), bila timeout atau di Laptop Mac/PC
// otomatis beralih ke akurasi standar (berbasis Wi-Fi/Jaringan) agar tidak macet.
function readPosition(): Promise<GeolocationPosition> {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Browser ini tidak bisa membaca lokasi."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        // Jika izin diblokir pengguna (code 1), langsung kembalikan ditolak
        if (err.code === err.PERMISSION_DENIED) {
          reject(err);
          return;
        }
        // Jika gagal karena perangkat tidak punya GPS (Laptop Mac/PC) atau timeout,
        // coba sekali lagi dengan akurasi standar berbasis Wi-Fi/jaringan.
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10_000,
          maximumAge: 60_000,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 4_000,
        maximumAge: 0,
      },
    );
  });
}

const DENIED = "denied";

function locationErrorMessage(error: unknown) {
  if (
    typeof GeolocationPositionError !== "undefined" &&
    error instanceof GeolocationPositionError
  ) {
    if (error.code === error.PERMISSION_DENIED) return DENIED;
    if (error.code === error.POSITION_UNAVAILABLE) return DENIED;
    if (error.code === error.TIMEOUT)
      return "Waktu deteksi lokasi habis. Pastikan GPS/Layanan Lokasi aktif.";
    return "Lokasi perangkat tidak terbaca. Pastikan GPS/Layanan Lokasi aktif, lalu coba lagi.";
  }
  return error instanceof Error ? error.message : "Lokasi perangkat tidak terbaca.";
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
  const [denied, setDenied] = useState(false);
  const [showLocationHelp, setShowLocationHelp] = useState(false);
  const [pending, startTransition] = useTransition();
  const busy = locating || pending;

  async function clock(kind: "in" | "out") {
    setConfirmOut(false);
    setError(null);
    setDenied(false);
    setLocating(true);
    let position: GeolocationPosition;
    try {
      position = await readPosition();
    } catch (problem) {
      const message = locationErrorMessage(problem);
      const isDenied =
        message === DENIED ||
        (typeof GeolocationPositionError !== "undefined" &&
          problem instanceof GeolocationPositionError &&
          (problem.code === problem.PERMISSION_DENIED ||
            problem.code === problem.POSITION_UNAVAILABLE));
      setDenied(isDenied);
      setError(isDenied ? null : message);
      if (isDenied) setShowLocationHelp(true);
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
              <span className="text-xs opacity-80">Absensi hari ini selesai.</span>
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
              <p className="text-sm text-muted-foreground">Belum absen hari ini.</p>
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
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden />
                Hanya bisa dalam {radius} m dari {outletName}.
              </span>
              <button
                type="button"
                onClick={() => setShowLocationHelp(true)}
                className="flex items-center gap-1 font-medium text-primary underline underline-offset-2 hover:text-primary/80"
              >
                <HelpCircle className="size-3.5" />
                Panduan aktifkan GPS / Lokasi di Laptop &amp; HP
              </button>
            </div>
          </div>
        )}
        {denied ? (
          <div
            role="alert"
            className="flex flex-col gap-fib-1 rounded-lg border border-amber-200 bg-amber-50 p-fib-2 text-sm text-amber-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-fib-1 font-medium">
                <MapPinOff className="size-5 shrink-0" aria-hidden />
                Akses lokasi / GPS belum aktif di perangkat Anda.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowLocationHelp(true)}
                className="h-8 border-amber-300 bg-amber-100/60 text-xs font-semibold text-amber-950 hover:bg-amber-200"
              >
                Buka Panduan Pengaturan
              </Button>
            </div>
            <p className="text-xs text-amber-800">
              Sistem tidak dapat membaca koordinat untuk memverifikasi radius outlet. Ikuti langkah
              di panduan untuk mengaktifkan izin lokasi di macOS/Windows atau browser.
            </p>
          </div>
        ) : null}
        <FormError message={error} />
      </SectionCard>

      <SectionCard
        title="Riwayat bulan ini"
        action={<p className="text-sm text-muted-foreground">Total {formatHours(monthHours)}</p>}
      >
        {history.length === 0 ? (
          <EmptyState plain icon={CalendarClock} title="Belum ada absensi bulan ini" />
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
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <Button onClick={() => clock("out")}>Ya, pulang</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <LocationHelpDialog
        open={showLocationHelp}
        onOpenChange={setShowLocationHelp}
        onRetry={() => clock(current ? "out" : "in")}
        busy={busy}
      />
    </>
  );
}

// Dialog panduan lengkap pengaturan izin lokasi & GPS untuk Laptop Mac, Windows, dan Smartphone.
function LocationHelpDialog({
  open,
  onOpenChange,
  onRetry,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
  busy: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary">
            <MapPin className="size-5" />
            <DialogTitle>Cara Mengaktifkan Akses Lokasi / GPS</DialogTitle>
          </div>
          <DialogDescription>
            Sistem membutuhkan koordinat lokasi perangkat untuk memverifikasi absensi berada dalam
            radius outlet.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-1 text-xs sm:text-sm">
          {/* macOS */}
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-primary mb-2">
              <Laptop className="size-4" />
              <span>Pengguna Laptop Mac (macOS):</span>
            </div>
            <ol className="list-decimal space-y-1.5 pl-4 text-foreground/90">
              <li>
                <strong>Nyalakan Wi-Fi di Mac:</strong> Laptop Mac tidak memiliki chip satelit GPS
                fisik; macOS menggunakan sinyal Wi-Fi sekitar untuk menentukan koordinat. Pastikan{" "}
                <strong>Wi-Fi di Mac Anda aktif (ON)</strong> di menu bar atas.
              </li>
              <li>
                Buka menu <strong>Apple ()</strong> di pojok kiri atas layar › pilih{" "}
                <strong>System Settings</strong> (Pengaturan Sistem).
              </li>
              <li>
                Pilih menu <strong>Privacy &amp; Security</strong> (Privasi &amp; Keamanan) › klik{" "}
                <strong>Location Services</strong> (Layanan Lokasi).
              </li>
              <li>
                Pastikan toggle utama <strong>Location Services</strong> aktif (<strong>ON</strong>
                ).
              </li>
              <li>
                Di daftar aplikasi di bawahnya, cari browser Anda (misalnya{" "}
                <strong>Google Chrome</strong> atau <strong>Safari</strong>) dan pastikan togolnya{" "}
                <strong>ON (Aktif)</strong>.
              </li>
              <li>
                Di browser ini, klik ikon <strong>gembok / setelan situs (tune icon)</strong> di
                sebelah kiri <code>localhost:3000</code> › ubah <strong>Location</strong> menjadi{" "}
                <strong>Allow (Izinkan)</strong>.
              </li>
            </ol>
            <div className="mt-2 rounded bg-primary/10 p-2 text-xs text-primary">
              💡 <strong>Tips Pengujian Mandiri:</strong> Jika Anda sedang menguji sistem di luar
              lokasi toko, Anda bisa menyimulasikan koordinat outlet Tostii lewat Chrome: tekan{" "}
              <code>Cmd + Option + I</code> › titik tiga ⋮ di DevTools › <em>More tools</em> ›{" "}
              <em>Sensors</em> › pada bagian <em>Location</em> masukkan koordinat Tostii (Lat:{" "}
              <code>-7.038502</code>, Long: <code>110.421205</code>).
            </div>
          </div>

          {/* Windows */}
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-foreground mb-1.5">
              <Laptop className="size-4" />
              <span>Pengguna Laptop Windows:</span>
            </div>
            <ol className="list-decimal space-y-1 pl-4 text-muted-foreground text-xs">
              <li>
                Buka <strong>Settings (Win + I) › Privacy &amp; security › Location</strong>.
              </li>
              <li>
                Aktifkan <strong>Location services</strong> dan izinkan peramban web Anda.
              </li>
              <li>
                Di browser, klik ikon gembok di sebelah URL › izinkan <strong>Location</strong>.
              </li>
            </ol>
          </div>

          {/* Smartphone */}
          <div className="rounded-lg border bg-muted/40 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-foreground mb-1.5">
              <Smartphone className="size-4" />
              <span>Pengguna HP (Android &amp; iPhone):</span>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-muted-foreground text-xs">
              <li>
                <strong>Android:</strong> Pastikan toggle Lokasi HP aktif › ketuk ikon setelan di
                samping URL Chrome › Izin › Lokasi › Izinkan.
              </li>
              <li>
                <strong>iPhone:</strong> Buka Pengaturan iPhone › Privasi &amp; Keamanan › Layanan
                Lokasi (ON) › Situs Web Safari › Saat Digunakan.
              </li>
            </ul>
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-end gap-2 pt-2">
          <DialogClose asChild>
            <Button variant="outline">Tutup</Button>
          </DialogClose>
          <Button
            onClick={() => {
              onOpenChange(false);
              onRetry();
            }}
            disabled={busy}
          >
            {busy ? "Membaca..." : "Coba Absen Sekarang"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
