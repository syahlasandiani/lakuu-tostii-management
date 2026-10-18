"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, KeyRound, MoreHorizontal, Plus, UserSearch } from "lucide-react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { NativeSelect } from "@/components/shared/native-select";
import { SwitchField } from "@/components/shared/switch-field";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  createEmployeeAction,
  deleteEmployeeAction,
  resetPasswordAction,
  setEmployeeActiveAction,
  updateEmployeeAction,
  type IssuedPassword,
} from "@/features/master/actions";
import { employeeTypeLabel } from "@/features/payroll/labels";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MasterEmployee } from "@/server/services/master-queries";

type EmployeesViewProps = {
  employees: MasterEmployee[];
  outlets: { id: number; name: string }[];
  today: string;
};

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; employee: MasterEmployee }
  | { kind: "reset"; employee: MasterEmployee }
  | { kind: "status"; employee: MasterEmployee }
  | { kind: "delete"; employee: MasterEmployee }
  | null;

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

// Kata sandi sementara acak: huruf dan angka tanpa karakter yang mudah tertukar (0/O, 1/l).
function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function StatusBadge({ employee }: { employee: MasterEmployee }) {
  const active = employee.status === "active";
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-fib-2 text-xs font-medium whitespace-nowrap",
        active ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-700",
      )}
    >
      <span
        className={cn("size-1.5 rounded-full", active ? "bg-emerald-600" : "bg-zinc-500")}
        aria-hidden
      />
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

function RowMenu({
  employee,
  onOpen,
}: {
  employee: MasterEmployee;
  onOpen: (state: DialogState) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={`Tindakan untuk ${employee.name}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => onOpen({ kind: "edit", employee })}>
          Ubah data karyawan
        </DropdownMenuItem>
        {employee.status === "active" ? (
          <DropdownMenuItem onSelect={() => onOpen({ kind: "reset", employee })}>
            Reset kata sandi
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => onOpen({ kind: "status", employee })}>
          {employee.status === "active" ? "Nonaktifkan" : "Aktifkan kembali"}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive"
          onSelect={() => onOpen({ kind: "delete", employee })}
        >
          Hapus karyawan
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function EmployeesView({ employees, outlets, today }: EmployeesViewProps) {
  const [outletFilter, setOutletFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [issued, setIssued] = useState<(IssuedPassword & { title: string }) | null>(null);
  const close = () => setDialog(null);

  const filtered = useMemo(
    () =>
      employees.filter(
        (employee) =>
          (outletFilter === "all" || String(employee.warehouseId) === outletFilter) &&
          (showInactive || employee.status === "active"),
      ),
    [employees, outletFilter, showInactive],
  );

  return (
    <>
      <div className="flex flex-col gap-fib-2 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-xl">Karyawan dan akun</h1>
        <Button className="h-11 self-start px-fib-2" onClick={() => setDialog({ kind: "create" })}>
          <Plus aria-hidden />
          Tambah karyawan
        </Button>
      </div>

      <SectionCard
        title="Daftar karyawan"
        action={
          <div className="flex flex-wrap items-center gap-fib-2">
            <SwitchField
              label="Tampilkan nonaktif"
              checked={showInactive}
              onChange={setShowInactive}
            />
            <NativeSelect
              aria-label="Filter outlet"
              value={outletFilter}
              onChange={(event) => setOutletFilter(event.target.value)}
              wrapperClassName="w-40"
            >
              <option value="all">Semua outlet</option>
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        }
      >
        <p className="-mt-fib-1 text-sm text-muted-foreground">
          Setiap karyawan punya akun sendiri untuk mengisi Cek Stok, pemasukan, dan absensinya.
        </p>
        {notice ? (
          <p role="status" className="rounded-lg bg-emerald-50 p-fib-2 text-sm text-emerald-800">
            {notice}
          </p>
        ) : null}
        {filtered.length === 0 ? (
          <EmptyState
            plain
            icon={UserSearch}
            title="Belum ada karyawan"
            description="Tambahkan karyawan beserta akunnya."
          />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[27, 12, 14, 14, 20, 10, 3].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-surface">
                  <th scope="col" className={headCell}>
                    Nama
                  </th>
                  <th scope="col" className={headCell}>
                    Outlet
                  </th>
                  <th scope="col" className={headCell}>
                    Jabatan
                  </th>
                  <th scope="col" className={headCell}>
                    Mulai kerja
                  </th>
                  <th scope="col" className={headCell}>
                    Email login
                  </th>
                  <th scope="col" className={headCell}>
                    Status
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">Tindakan</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((employee) => (
                  <tr key={employee.id} className="border-b transition-colors hover:bg-surface/60">
                    <td className={bodyCell}>
                      <div className="flex items-center gap-fib-2">
                        <span
                          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-medium text-primary"
                          aria-hidden
                        >
                          {initials(employee.name)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/super/master/employees/${employee.id}`}
                            className="block truncate font-medium hover:text-primary hover:underline"
                          >
                            {employee.name}
                          </Link>
                          {employee.mustChangePassword && employee.status === "active" ? (
                            <p className="text-xs text-amber-700">
                              Belum mengganti kata sandi sementara
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className={bodyCell}>{employee.outlet}</td>
                    <td className={bodyCell}>
                      {employee.position}
                      <span className="block text-xs text-muted-foreground">
                        {employeeTypeLabel[employee.type]}
                      </span>
                    </td>
                    <td className={bodyCell}>{formatDateKey(employee.startDate)}</td>
                    <td className={cn(bodyCell, "truncate")}>{employee.email}</td>
                    <td className={bodyCell}>
                      <StatusBadge employee={employee} />
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      <RowMenu employee={employee} onOpen={setDialog} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {filtered.map((employee) => (
                <li
                  key={employee.id}
                  className="flex items-start justify-between gap-fib-2 border-b py-fib-2 first:pt-0"
                >
                  <div className="flex min-w-0 flex-col gap-0.5 leading-tight">
                    <Link
                      href={`/super/master/employees/${employee.id}`}
                      className="truncate font-medium hover:text-primary hover:underline"
                    >
                      {employee.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {employee.outlet} · {employee.position} · {employeeTypeLabel[employee.type]}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{employee.email}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <StatusBadge employee={employee} />
                    <RowMenu employee={employee} onOpen={setDialog} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <EmployeeFormDialog
        state={dialog?.kind === "create" || dialog?.kind === "edit" ? dialog : null}
        outlets={outlets}
        today={today}
        onClose={close}
        onIssued={setIssued}
      />
      <ResetPasswordDialog
        employee={dialog?.kind === "reset" ? dialog.employee : null}
        onClose={close}
        onIssued={setIssued}
      />
      <IssuedPasswordDialog issued={issued} onClose={() => setIssued(null)} />
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(open) => !open && close()}
        title={dialog?.kind === "delete" ? `Hapus ${dialog.employee.name}?` : "Hapus karyawan?"}
        description="Bila akunnya belum pernah dipakai, karyawan dan akunnya dihapus permanen. Bila sudah punya riwayat (login, absensi, isian), karyawan dinonaktifkan dan disembunyikan supaya riwayatnya tetap utuh."
        confirmLabel="Hapus"
        destructive
        onConfirm={async () => {
          if (dialog?.kind !== "delete") return { ok: true, data: undefined };
          const name = dialog.employee.name;
          const result = await deleteEmployeeAction(dialog.employee.id);
          if (!result.ok) return result;
          setNotice(
            result.data.outcome === "deleted"
              ? `${name} dihapus permanen.`
              : `${name} sudah punya riwayat, jadi dinonaktifkan dan disembunyikan.`,
          );
          return { ok: true, data: undefined };
        }}
      />
      <ConfirmDialog
        open={dialog?.kind === "status"}
        onOpenChange={(open) => !open && close()}
        title={
          dialog?.kind === "status" && dialog.employee.status === "active"
            ? "Nonaktifkan karyawan?"
            : "Aktifkan kembali karyawan?"
        }
        description={
          dialog?.kind === "status" && dialog.employee.status === "active"
            ? `Akun ${dialog.employee.name} langsung tidak bisa dipakai, termasuk yang sedang login. Riwayat isiannya tetap tersimpan.`
            : "Akunnya bisa dipakai login lagi dengan kata sandi terakhir."
        }
        confirmLabel={
          dialog?.kind === "status" && dialog.employee.status === "active"
            ? "Nonaktifkan"
            : "Aktifkan"
        }
        destructive={dialog?.kind === "status" && dialog.employee.status === "active"}
        onConfirm={() =>
          dialog?.kind === "status"
            ? setEmployeeActiveAction(dialog.employee.id, dialog.employee.status !== "active")
            : Promise.resolve({ ok: true, data: undefined })
        }
      />
    </>
  );
}

function EmployeeFormDialog({
  state,
  outlets,
  today,
  onClose,
  onIssued,
}: {
  state: { kind: "create" } | { kind: "edit"; employee: MasterEmployee } | null;
  outlets: { id: number; name: string }[];
  today: string;
  onClose: () => void;
  onIssued: (issued: IssuedPassword & { title: string }) => void;
}) {
  const employee = state?.kind === "edit" ? state.employee : null;

  return (
    <FormDialog<IssuedPassword | undefined>
      open={state !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={employee ? `Ubah ${employee.name}` : "Tambah karyawan"}
      description={
        employee
          ? undefined
          : "Karyawan dibuat bersama akun admin outlet di outletnya. Kata sandi sementara dibuat sistem setelah disimpan."
      }
      action={employee ? updateEmployeeAction : createEmployeeAction}
      onSuccess={(data) => {
        if (data) onIssued({ ...data, title: "Akun karyawan dibuat" });
      }}
      submitLabel={employee ? "Simpan perubahan" : "Simpan karyawan"}
    >
      {employee ? <input type="hidden" name="employeeId" value={employee.id} /> : null}
      <Field label="Nama" htmlFor="employee-name">
        <Input
          id="employee-name"
          name="name"
          defaultValue={employee?.name}
          required
          autoComplete="off"
          className="h-11"
        />
      </Field>
      <div className="grid gap-fib-2 sm:grid-cols-2">
        <Field label="Outlet" htmlFor="employee-outlet">
          <NativeSelect
            id="employee-outlet"
            name="warehouseId"
            defaultValue={employee?.warehouseId ?? ""}
            required
          >
            <option value="" disabled>
              Pilih outlet
            </option>
            {outlets.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Jabatan" htmlFor="employee-position">
          <Input
            id="employee-position"
            name="position"
            defaultValue={employee?.position}
            placeholder="Barista"
            required
            autoComplete="off"
            className="h-11"
          />
        </Field>
      </div>
      <Field label="Tipe" htmlFor="employee-type">
        <NativeSelect
          id="employee-type"
          name="type"
          defaultValue={employee?.type ?? "permanent"}
          required
        >
          <option value="permanent">Tetap</option>
          <option value="intern">Magang</option>
        </NativeSelect>
      </Field>
      <Field label="Mulai kerja" htmlFor="employee-start">
        <Input
          id="employee-start"
          name="startDate"
          type="date"
          defaultValue={employee?.startDate ?? today}
          max={today}
          required
          className="h-11"
        />
      </Field>
      {employee ? null : (
        <>
          <Field label="Email untuk login" htmlFor="employee-email">
            <Input
              id="employee-email"
              name="email"
              type="email"
              required
              autoComplete="off"
              className="h-11"
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function ResetPasswordDialog({
  employee,
  onClose,
  onIssued,
}: {
  employee: MasterEmployee | null;
  onClose: () => void;
  onIssued: (issued: IssuedPassword & { title: string }) => void;
}) {
  return (
    <FormDialog<IssuedPassword>
      open={employee !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={employee ? `Reset kata sandi ${employee.name}` : "Reset kata sandi"}
      description="Sistem membuat kata sandi sementara baru dan sesi login yang sedang aktif langsung berakhir."
      action={resetPasswordAction}
      onSuccess={(data) => onIssued({ ...data, title: "Kata sandi direset" })}
      submitLabel="Reset kata sandi"
    >
      {employee ? <input type="hidden" name="userId" value={employee.userId} /> : null}
    </FormDialog>
  );
}

// Kata sandi sementara hanya tampil sekali, tepat setelah dibuat. Setelah ditutup tidak bisa dilihat lagi.
function IssuedPasswordDialog({
  issued,
  onClose,
}: {
  issued: (IssuedPassword & { title: string }) | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      open={issued !== null}
      onOpenChange={(open) => {
        if (open) return;
        setCopied(false);
        onClose();
      }}
    >
      <DialogContent className="p-fib-3 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-fib-1 text-lg">
            <KeyRound className="size-5 text-primary" aria-hidden />
            {issued?.title}
          </DialogTitle>
          <DialogDescription>
            Berikan ke karyawan. Kata sandi ini hanya tampil sekali dan wajib diganti saat login
            pertama.
          </DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col gap-fib-1 text-sm">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="font-medium">{issued?.email}</dd>
          <dt className="text-muted-foreground">Kata sandi sementara</dt>
          <dd className="flex items-center gap-fib-1">
            <code
              aria-label="Kata sandi sementara"
              className="flex-1 rounded-lg bg-surface px-fib-2 py-fib-1 font-mono text-base"
            >
              {issued?.temporaryPassword}
            </code>
            <Button
              type="button"
              variant="outline"
              className="h-11 px-fib-2"
              onClick={async () => {
                await navigator.clipboard?.writeText(issued?.temporaryPassword ?? "");
                setCopied(true);
              }}
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Tersalin" : "Salin"}
            </Button>
          </dd>
        </dl>
        <DialogFooter>
          <Button className="h-11 px-fib-3" onClick={onClose}>
            Sudah dicatat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
