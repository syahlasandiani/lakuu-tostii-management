"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { LocateFixed, MapPin, MapPinOff } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Field } from "@/components/shared/field";
import { FormError } from "@/components/shared/form-error";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DEFAULT_GEOFENCE_RADIUS } from "@/config/attendance";
import { setOutletLocationAction } from "@/features/attendance/actions";

type Outlet = {
  id: number;
  name: string;
  business: string;
  latitude: number | null;
  longitude: number | null;
  radius: number;
};

type Editing = { outlet: Outlet; latitude: string; longitude: string; radius: string };

// Lokasi outlet untuk tombol absen. Paling mudah diatur sambil berdiri di outlet.
export function OutletsView({ outlets }: { outlets: Outlet[] }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();

  function useMyLocation() {
    if (!editing) return;
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setEditing({
          ...editing,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        });
      },
      () => {
        setLocating(false);
        setError("Lokasi tidak terbaca. Izinkan akses lokasi dan pastikan GPS menyala.");
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  function save() {
    if (!editing) return;
    const input = {
      warehouseId: editing.outlet.id,
      latitude: Number(editing.latitude.replace(",", ".")),
      longitude: Number(editing.longitude.replace(",", ".")),
      radius: Number(editing.radius),
    };
    if (![input.latitude, input.longitude, input.radius].every(Number.isFinite)) {
      setError("Isi garis lintang, garis bujur, dan radius dengan angka.");
      return;
    }
    startTransition(async () => {
      const result = await setOutletLocationAction(input);
      if (result.ok) {
        toast.success(`Lokasi ${editing.outlet.name} disimpan.`);
        setEditing(null);
      } else setError(result.message);
    });
  }

  return (
    <>
      <PageHeader title="Outlet" />
      <SectionCard title="Lokasi untuk absensi">
        <ul className="flex flex-col">
          {outlets.map((outlet) => {
            const ready = outlet.latitude !== null;
            return (
              <li
                key={outlet.id}
                className="flex flex-col gap-fib-1 border-b py-fib-2 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-fib-2">
                  {ready ? (
                    <MapPin className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <MapPinOff
                      className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                  )}
                  <div className="flex flex-col leading-tight">
                    <span className="font-medium">{outlet.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {ready
                        ? `${outlet.latitude}, ${outlet.longitude} · radius ${outlet.radius} m`
                        : "Lokasi belum diatur, karyawan belum bisa absen"}
                    </span>
                  </div>
                </div>
                <Button
                  variant="outline"
                  className="h-11 px-fib-2"
                  onClick={() => {
                    setError(null);
                    setEditing({
                      outlet,
                      latitude: outlet.latitude?.toFixed(6) ?? "",
                      longitude: outlet.longitude?.toFixed(6) ?? "",
                      radius: String(ready ? outlet.radius : DEFAULT_GEOFENCE_RADIUS),
                    });
                  }}
                >
                  {ready ? "Ubah lokasi" : "Atur lokasi"}
                </Button>
              </li>
            );
          })}
        </ul>
      </SectionCard>

      <Dialog open={editing !== null} onOpenChange={(value) => !value && setEditing(null)}>
        <DialogContent className="p-fib-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">Lokasi {editing?.outlet.name}</DialogTitle>
            <DialogDescription>
              Karyawan hanya bisa absen dalam radius ini dari titik outlet.
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <div className="flex flex-col gap-fib-2">
              <Button
                variant="outline"
                className="h-11 px-fib-2"
                disabled={locating}
                onClick={useMyLocation}
              >
                <LocateFixed aria-hidden />
                {locating ? "Membaca lokasi..." : "Pakai lokasi saya sekarang"}
              </Button>
              <div className="grid grid-cols-2 gap-fib-2">
                <Field label="Garis lintang" htmlFor="outlet-lat">
                  <Input
                    id="outlet-lat"
                    inputMode="decimal"
                    value={editing.latitude}
                    onChange={(event) => setEditing({ ...editing, latitude: event.target.value })}
                    placeholder="-7.050000"
                    className="h-11"
                  />
                </Field>
                <Field label="Garis bujur" htmlFor="outlet-lng">
                  <Input
                    id="outlet-lng"
                    inputMode="decimal"
                    value={editing.longitude}
                    onChange={(event) => setEditing({ ...editing, longitude: event.target.value })}
                    placeholder="110.440000"
                    className="h-11"
                  />
                </Field>
              </div>
              <Field label="Radius (meter)" htmlFor="outlet-radius">
                <Input
                  id="outlet-radius"
                  inputMode="numeric"
                  value={editing.radius}
                  onChange={(event) =>
                    setEditing({ ...editing, radius: event.target.value.replace(/\D/g, "") })
                  }
                  className="h-11"
                />
              </Field>
              <FormError message={error} />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" className="h-11 px-fib-2" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button className="h-11 px-fib-3" disabled={pending} onClick={save}>
              {pending ? "Menyimpan..." : "Simpan lokasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
