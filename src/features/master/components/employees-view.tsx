"use client";

import { useMemo, useState } from "react";
import { MoreHorizontal, Plus, RefreshCw, UserSearch } from "lucide-react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { NativeSelect } from "@/components/shared/native-select";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  createEmployeeAction,
  resetPasswordAction,
  setEmployeeActiveAction,
  updateEmployeeAction,
} from "@/features/master/actions";
import { formatDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MasterEmployee } from "@/server/services/master-queries";

type EmployeesViewProps = {
  employees: MasterEmployee[];
  businesses: { id: number; name: string }[];
  today: string;
};

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; employee: MasterEmployee }
  | { kind: "reset"; employee: MasterEmployee }
  | { kind: "status"; employee: MasterEmployee }
  | null;

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "h-[4.25rem] px-fib-2 text-sm";

// Kata sandi sementara acak: huruf dan angka tanpa karakter yang mudah tertukar (0/O, 1/l).
function generatePassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function EmployeesView({ employees, businesses, today }: EmployeesViewProps) {
  const [businessFilter, setBusinessFilter] = useState("all");
  const [dialog, setDialog] = useState<DialogState>(null);
  const close = () => setDialog(null);

  const filtered = useMemo(
    () =>
      employees.filter(
        (employee) => businessFilter === "all" || String(employee.businessId) === businessFilter,
      ),
    [employees, businessFilter],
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
          <NativeSelect
            aria-label="Filter usaha"
            value={businessFilter}
            onChange={(event) => setBusinessFilter(event.target.value)}
            wrapperClassName="w-40"
          >
            <option value="all">Semua usaha</option>
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name}
              </option>
            ))}
          </NativeSelect>
        }
      >
        <p className="-mt-fib-1 text-sm text-muted-foreground">
          Setiap karyawan punya akun sendiri untuk mengisi Cek Stok dan pemasukan outletnya.
        </p>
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
                    Usaha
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
                          <p className="truncate font-medium">{employee.name}</p>
                          {employee.mustChangePassword && employee.status === "active" ? (
                            <p className="text-xs text-amber-700">
                              Belum mengganti kata sandi sementara
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className={bodyCell}>{employee.business}</td>
                    <td className={bodyCell}>{employee.position}</td>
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
                    <p className="truncate font-medium">{employee.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {employee.business} · {employee.position}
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
        businesses={businesses}
        today={today}
        onClose={close}
      />
      <ResetPasswordDialog
        employee={dialog?.kind === "reset" ? dialog.employee : null}
        onClose={close}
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

function TemporaryPasswordField({
  id,
  password,
  onChange,
}: {
  id: string;
  password: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field
      label="Kata sandi sementara"
      htmlFor={id}
      hint="Berikan ke karyawan. Ia wajib menggantinya saat login pertama."
    >
      <div className="flex gap-fib-1">
        <Input
          id={id}
          name="temporaryPassword"
          value={password}
          onChange={(event) => onChange(event.target.value)}
          required
          minLength={8}
          autoComplete="off"
          className="h-11 font-mono"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 px-fib-2"
          onClick={() => onChange(generatePassword())}
        >
          <RefreshCw aria-hidden />
          Acak
        </Button>
      </div>
    </Field>
  );
}

function EmployeeFormDialog({
  state,
  businesses,
  today,
  onClose,
}: {
  state: { kind: "create" } | { kind: "edit"; employee: MasterEmployee } | null;
  businesses: { id: number; name: string }[];
  today: string;
  onClose: () => void;
}) {
  const employee = state?.kind === "edit" ? state.employee : null;
  const [password, setPassword] = useState("");

  return (
    <FormDialog
      open={state !== null}
      onOpenChange={(open) => {
        if (open) return;
        setPassword("");
        onClose();
      }}
      title={employee ? `Ubah ${employee.name}` : "Tambah karyawan"}
      description={
        employee ? undefined : "Karyawan dibuat bersama akun admin outlet untuk usahanya."
      }
      action={employee ? updateEmployeeAction : createEmployeeAction}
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
        <Field label="Usaha" htmlFor="employee-business">
          <NativeSelect
            id="employee-business"
            name="businessId"
            defaultValue={employee?.businessId ?? ""}
            required
          >
            <option value="" disabled>
              Pilih usaha
            </option>
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name}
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
          <TemporaryPasswordField
            id="employee-password"
            password={password}
            onChange={setPassword}
          />
        </>
      )}
    </FormDialog>
  );
}

function ResetPasswordDialog({
  employee,
  onClose,
}: {
  employee: MasterEmployee | null;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");

  return (
    <FormDialog
      open={employee !== null}
      onOpenChange={(open) => {
        if (open) return;
        setPassword("");
        onClose();
      }}
      title={employee ? `Reset kata sandi ${employee.name}` : "Reset kata sandi"}
      description="Sesi login yang sedang aktif langsung berakhir. Catat kata sandi sementara ini sebelum menyimpan."
      action={resetPasswordAction}
      submitLabel="Reset kata sandi"
    >
      {employee ? <input type="hidden" name="userId" value={employee.userId} /> : null}
      <TemporaryPasswordField id="reset-password" password={password} onChange={setPassword} />
    </FormDialog>
  );
}
