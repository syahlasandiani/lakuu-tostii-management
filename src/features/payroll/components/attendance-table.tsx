"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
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
import { deleteAttendanceAction, saveAttendanceAction } from "@/features/attendance/actions";
import { formatDateKey, formatRupiah } from "@/lib/format";
import type { PayDay } from "@/server/services/payroll";

type Editing =
  | { kind: "save"; date: string; checkIn: string; checkOut: string; isNew: boolean }
  | { kind: "delete"; date: string };

const formatHours = (hours: number) => `${String(hours).replace(".", ",")} jam`;

// Absensi sebulan dengan upah dan insentif per hari. Isi, ubah, dan hapus wajib alasan.
// Jam pulang yang dikosongkan berarti belum pulang (dihitung 0 jam).
export function AttendanceTable({
  employeeId,
  days,
  today,
}: {
  employeeId: number;
  days: PayDay[];
  today: string;
}) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open(next: Editing) {
    setReason("");
    setError(null);
    setEditing(next);
  }

  const timesValid =
    editing?.kind !== "save" ||
    (editing.checkIn !== "" && (editing.checkOut === "" || editing.checkOut > editing.checkIn));

  function submit() {
    if (!editing) return;
    startTransition(async () => {
      const result =
        editing.kind === "delete"
          ? await deleteAttendanceAction({ employeeId, date: editing.date, reason })
          : await saveAttendanceAction({
              employeeId,
              date: editing.date,
              checkIn: editing.checkIn,
              checkOut: editing.checkOut === "" ? null : editing.checkOut,
              reason,
            });
      if (result.ok) {
        toast.success(editing.kind === "delete" ? "Absensi dihapus." : "Absensi disimpan.");
        setEditing(null);
      } else setError(result.message);
    });
  }

  return (
    <SectionCard
      title="Absensi"
      action={
        <Button
          variant="outline"
          className="h-11 px-fib-2"
          onClick={() =>
            open({ kind: "save", date: today, checkIn: "", checkOut: "", isNew: true })
          }
        >
          <Plus aria-hidden />
          Isi absensi
        </Button>
      }
    >
      {days.length === 0 ? (
        <EmptyState plain icon={CalendarClock} title="Belum ada absensi di bulan ini" />
      ) : (
        <ul className="flex flex-col">
          {days.map((day) => (
            <li
              key={day.date}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-fib-1 border-b py-fib-1 text-sm last:border-0 sm:grid-cols-[9rem_12rem_minmax(0,1fr)_auto]"
            >
              <span className="font-medium">{formatDateKey(day.date)}</span>
              <span className="text-muted-foreground max-sm:order-3">
                {day.checkIn}–
                {day.checkOut ?? <span className="font-medium text-amber-700">belum pulang</span>} (
                {formatHours(day.hours)}){day.manual ? " · diisi Super Admin" : ""}
              </span>
              <span className="max-sm:order-4 sm:text-right">
                {formatRupiah(Number(day.wage))}
                {Number(day.incentive) > 0 ? (
                  <span className="text-muted-foreground">
                    {" "}
                    + insentif {formatRupiah(Number(day.incentive))}
                  </span>
                ) : null}
              </span>
              <span className="flex gap-1 max-sm:order-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Ubah absensi ${formatDateKey(day.date)}`}
                  onClick={() =>
                    open({
                      kind: "save",
                      date: day.date,
                      checkIn: day.checkIn,
                      checkOut: day.checkOut ?? "",
                      isNew: false,
                    })
                  }
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={`Hapus absensi ${formatDateKey(day.date)}`}
                  onClick={() => open({ kind: "delete", date: day.date })}
                >
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(value) => !value && setEditing(null)}>
        <DialogContent className="p-fib-3 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">
              {editing?.kind === "delete"
                ? `Hapus absensi ${formatDateKey(editing.date)}?`
                : editing?.isNew
                  ? "Isi absensi"
                  : `Ubah absensi ${editing ? formatDateKey(editing.date) : ""}`}
            </DialogTitle>
            <DialogDescription>
              Upah dan insentif dihitung ulang otomatis. Alasan dicatat di riwayat perubahan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-fib-2">
            {editing?.kind === "save" ? (
              <>
                {editing.isNew ? (
                  <Field label="Tanggal" htmlFor="attendance-date">
                    <Input
                      id="attendance-date"
                      type="date"
                      max={today}
                      value={editing.date}
                      onChange={(event) => setEditing({ ...editing, date: event.target.value })}
                      className="h-11"
                    />
                  </Field>
                ) : null}
                <div className="grid grid-cols-2 gap-fib-2">
                  <Field label="Jam masuk" htmlFor="edit-in">
                    <Input
                      id="edit-in"
                      type="time"
                      value={editing.checkIn}
                      onChange={(event) => setEditing({ ...editing, checkIn: event.target.value })}
                      className="h-11"
                    />
                  </Field>
                  <Field label="Jam pulang" htmlFor="edit-out" hint="Kosongkan bila belum pulang.">
                    <Input
                      id="edit-out"
                      type="time"
                      value={editing.checkOut}
                      onChange={(event) => setEditing({ ...editing, checkOut: event.target.value })}
                      className="h-11"
                    />
                  </Field>
                </div>
              </>
            ) : null}
            <Field label="Alasan" htmlFor="attendance-reason">
              <Input
                id="attendance-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Contoh: lupa absen pulang"
                autoComplete="off"
                className="h-11"
              />
            </Field>
            <FormError message={error} />
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-11 px-fib-2" onClick={() => setEditing(null)}>
              Batal
            </Button>
            <Button
              className="h-11 px-fib-3"
              variant={editing?.kind === "delete" ? "destructive" : "default"}
              disabled={pending || reason.trim().length < 3 || !timesValid}
              onClick={submit}
            >
              {pending ? "Menyimpan..." : editing?.kind === "delete" ? "Hapus" : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}
