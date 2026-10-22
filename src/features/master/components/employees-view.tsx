"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  ChevronRight,
  Copy,
  KeyRound,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserPlus,
  UserSearch,
  UserX,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { NativeSelect } from "@/components/shared/native-select";
import { SwitchField } from "@/components/shared/switch-field";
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
import {
  createEmployeeAccountAction,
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

type SuperAdminAccount = {
  userId: number;
  name: string;
  email: string;
  mustChangePassword: boolean;
};

type EmployeesViewProps = {
  employees: MasterEmployee[];
  outlets: { id: number; name: string }[];
  superAdmins: SuperAdminAccount[];
  currentUserId: number;
  today: string;
};

// Akun yang kata sandinya direset: karyawan atau super admin lain.
type ResetTarget = { userId: number; name: string };

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; employee: MasterEmployee }
  | { kind: "reset"; target: ResetTarget }
  | { kind: "account"; employee: MasterEmployee }
  | { kind: "status"; employee: MasterEmployee }
  | { kind: "delete"; employee: MasterEmployee }
  | null;

// Tombol tindakan di halaman rincian karyawan (spesifikasi 5.3): Ubah, Reset kata sandi (punya akun
// dan aktif) atau Buat akun (belum punya akun dan aktif), Nonaktifkan atau Aktifkan, dan Hapus.
// Semua terlihat sebagai tombol, tidak disembunyikan di menu.
export function EmployeeActions({
  employee,
  outlets,
  today,
}: {
  employee: MasterEmployee;
  outlets: { id: number; name: string }[];
  today: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [issued, setIssued] = useState<(IssuedPassword & { title: string }) | null>(null);
  const close = () => setDialog(null);
  const active = employee.status === "active";

  return (
    <>
      <Button
        variant="outline"
        className="h-11 px-fib-2"
        onClick={() => setDialog({ kind: "edit", employee })}
      >
        <Pencil aria-hidden />
        Ubah data
      </Button>
      {active && employee.userId !== null ? (
        <Button
          variant="outline"
          className="h-11 px-fib-2"
          onClick={() =>
            setDialog({
              kind: "reset",
              target: { userId: employee.userId!, name: employee.name },
            })
          }
        >
          <KeyRound aria-hidden />
          Reset kata sandi
        </Button>
      ) : null}
      {active && employee.userId === null ? (
        <Button
          variant="outline"
          className="h-11 px-fib-2"
          onClick={() => setDialog({ kind: "account", employee })}
        >
          <UserPlus aria-hidden />
          Buat akun
        </Button>
      ) : null}
      <Button
        variant="outline"
        className="h-11 px-fib-2"
        onClick={() => setDialog({ kind: "status", employee })}
      >
        {active ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
        {active ? "Nonaktifkan" : "Aktifkan kembali"}
      </Button>
      <Button
        variant="outline"
        className="h-11 px-fib-2 text-destructive hover:text-destructive"
        onClick={() => setDialog({ kind: "delete", employee })}
      >
        <Trash2 aria-hidden />
        Hapus
      </Button>

      <EmployeeFormDialog
        state={dialog?.kind === "edit" ? dialog : null}
        outlets={outlets}
        today={today}
        onClose={close}
        onIssued={setIssued}
      />
      <ResetPasswordDialog
        target={dialog?.kind === "reset" ? dialog.target : null}
        onClose={close}
        onIssued={setIssued}
      />
      <CreateAccountDialog
        employee={dialog?.kind === "account" ? dialog.employee : null}
        onClose={close}
        onIssued={setIssued}
      />
      <IssuedPasswordDialog issued={issued} onClose={() => setIssued(null)} />
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(open) => !open && close()}
        title={`Hapus ${employee.name}?`}
        description="Bila belum punya riwayat, karyawan beserta akunnya dihapus permanen. Bila sudah punya riwayat (absensi, atau akunnya pernah mengisi data), karyawan dinonaktifkan dan disembunyikan supaya riwayatnya tetap utuh."
        confirmLabel="Hapus"
        destructive
        onConfirm={async () => {
          const result = await deleteEmployeeAction(employee.id);
          if (!result.ok) return result;
          if (result.data.outcome === "deleted") {
            toast.success(`${employee.name} dihapus.`);
            router.push("/super/employees");
          } else {
            toast.success(
              `${employee.name} sudah punya riwayat, jadi dinonaktifkan dan disembunyikan dari daftar.`,
            );
          }
          return { ok: true, data: undefined };
        }}
      />
      <ConfirmDialog
        open={dialog?.kind === "status"}
        onOpenChange={(open) => !open && close()}
        title={active ? "Nonaktifkan karyawan?" : "Aktifkan kembali karyawan?"}
        description={
          active
            ? `Akun ${employee.name} langsung tidak bisa dipakai, termasuk yang sedang login. Riwayat isiannya tetap tersimpan.`
            : employee.userId === null
              ? `${employee.name} kembali muncul di daftar karyawan aktif.`
              : "Akunnya tetap nonaktif sampai kata sandinya direset."
        }
        confirmLabel={active ? "Nonaktifkan" : "Aktifkan"}
        destructive={active}
        onConfirm={async () => {
          const result = await setEmployeeActiveAction(employee.id, !active);
          if (result.ok) {
            toast.success(
              active ? `${employee.name} dinonaktifkan.` : `${employee.name} diaktifkan kembali.`,
            );
          }
          return result;
        }}
      />
    </>
  );
}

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

// Info akun di daftar karyawan (spesifikasi 5.3): email, "Belum punya akun", "Akun nonaktif", atau
// "Sandi sementara".
function AccountInfo({ employee }: { employee: MasterEmployee }) {
  if (employee.email === null) {
    return <span className="text-muted-foreground">Belum punya akun</span>;
  }
  return (
    <>
      <span className="block truncate">{employee.email}</span>
      {!employee.accountActive ? (
        <span className="block text-xs text-zinc-600">Akun nonaktif</span>
      ) : employee.mustChangePassword ? (
        <span className="block text-xs text-amber-700">Sandi sementara</span>
      ) : null}
    </>
  );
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

export function EmployeesView({
  employees,
  outlets,
  superAdmins,
  currentUserId,
  today,
}: EmployeesViewProps) {
  const [outletFilter, setOutletFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const router = useRouter();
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
      <PageHeader
        title="Karyawan"
        description="Setiap karyawan outlet punya akun sendiri. Gudangnya mengikuti outlet tempat karyawan bekerja."
      >
        <Button className="h-11 px-fib-2" onClick={() => setDialog({ kind: "create" })}>
          <Plus aria-hidden />
          Tambah karyawan
        </Button>
      </PageHeader>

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
          Setiap karyawan bisa punya akun sendiri untuk mengisi rekap stok, laporan pemasukan, dan
          absensinya. Klik karyawan untuk melihat absensi, mengubah data, atau mengatur akunnya.
        </p>
        {filtered.length === 0 ? (
          <EmptyState
            plain
            icon={UserSearch}
            title="Belum ada karyawan"
            description="Tambahkan karyawan; akunnya bisa dibuat sekaligus atau belakangan."
          />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[26, 11, 14, 13, 20, 9, 7].map((width, index) => (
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
                    Akun
                  </th>
                  <th scope="col" className={headCell}>
                    Status
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">Rincian</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((employee) => (
                  <tr
                    key={employee.id}
                    className="cursor-pointer border-b transition-colors hover:bg-surface/60"
                    onClick={() => router.push(`/super/employees/${employee.id}`)}
                  >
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
                            href={`/super/employees/${employee.id}`}
                            className="block truncate font-medium hover:text-primary hover:underline"
                          >
                            {employee.name}
                          </Link>
                        </div>
                      </div>
                    </td>
                    <td className={bodyCell}>{employee.outlet}</td>
                    <td className={bodyCell}>
                      {employee.position ?? "-"}
                      <span className="block text-xs text-muted-foreground">
                        {employeeTypeLabel[employee.type]}
                      </span>
                    </td>
                    <td className={bodyCell}>
                      {employee.startDate ? formatDateKey(employee.startDate) : "-"}
                    </td>
                    <td className={bodyCell}>
                      <AccountInfo employee={employee} />
                    </td>
                    <td className={bodyCell}>
                      <StatusBadge employee={employee} />
                    </td>
                    <td className={cn(bodyCell, "text-right")}>
                      <span className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
                        Rincian
                        <ChevronRight className="size-4" aria-hidden />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {filtered.map((employee) => (
                <li key={employee.id} className="border-b last:border-0">
                  <Link
                    href={`/super/employees/${employee.id}`}
                    className="flex items-center justify-between gap-fib-2 py-fib-2"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5 leading-tight">
                      <span className="truncate font-medium">{employee.name}</span>
                      <p className="text-xs text-muted-foreground">
                        {[employee.outlet, employeeTypeLabel[employee.type], employee.position]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <AccountInfo employee={employee} />
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <StatusBadge employee={employee} />
                      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <SectionCard title="Akun super admin">
        <p className="-mt-fib-1 text-sm text-muted-foreground">
          Akun pemilik dibuat saat pemasangan. Kata sandi akun sendiri diganti lewat menu akun di
          pojok kanan atas.
        </p>
        <ul className="flex flex-col">
          {superAdmins.map((admin) => (
            <li
              key={admin.userId}
              className="flex flex-wrap items-center justify-between gap-fib-2 border-b py-fib-2 last:border-0"
            >
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="font-medium">{admin.name}</span>
                <span className="truncate text-xs text-muted-foreground">{admin.email}</span>
                {admin.mustChangePassword ? (
                  <span className="text-xs text-amber-700">Sandi sementara</span>
                ) : null}
              </div>
              {admin.userId === currentUserId ? (
                <span className="text-sm text-muted-foreground">Akun Anda</span>
              ) : (
                <Button
                  variant="outline"
                  className="h-11 px-fib-2"
                  onClick={() => setDialog({ kind: "reset", target: admin })}
                >
                  <KeyRound aria-hidden />
                  Reset kata sandi
                </Button>
              )}
            </li>
          ))}
        </ul>
      </SectionCard>

      <EmployeeFormDialog
        state={dialog?.kind === "create" ? dialog : null}
        outlets={outlets}
        today={today}
        onClose={close}
        onIssued={setIssued}
      />
      <ResetPasswordDialog
        target={dialog?.kind === "reset" ? dialog.target : null}
        onClose={close}
        onIssued={setIssued}
      />
      <IssuedPasswordDialog issued={issued} onClose={() => setIssued(null)} />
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
          : "Isi email bila karyawan perlu akun. Kata sandi sementara dibuat sistem setelah disimpan."
      }
      action={employee ? updateEmployeeAction : createEmployeeAction}
      onSuccess={(data) => {
        if (data) onIssued({ ...data, title: "Akun karyawan dibuat" });
      }}
      submitLabel={employee ? "Simpan perubahan" : "Simpan karyawan"}
      successMessage={employee ? "Data karyawan disimpan." : "Karyawan ditambahkan."}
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
        <Field label="Jabatan (opsional)" htmlFor="employee-position">
          <Input
            id="employee-position"
            name="position"
            defaultValue={employee?.position ?? ""}
            placeholder="Barista"
            maxLength={80}
            autoComplete="off"
            className="h-11"
          />
        </Field>
      </div>
      <Field
        label="Tipe"
        htmlFor="employee-type"
        hint="Menentukan tarif per jam; insentif hanya untuk karyawan tetap."
      >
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
      <Field label="Tanggal masuk (opsional)" htmlFor="employee-start">
        <Input
          id="employee-start"
          name="startDate"
          type="date"
          defaultValue={employee ? (employee.startDate ?? "") : today}
          max={today}
          className="h-11"
        />
      </Field>
      {employee ? null : (
        <Field
          label="Email untuk akun (opsional)"
          htmlFor="employee-email"
          hint="Bila diisi, akun dibuat dengan kata sandi sementara."
        >
          <Input
            id="employee-email"
            name="email"
            type="email"
            autoComplete="off"
            className="h-11"
          />
        </Field>
      )}
    </FormDialog>
  );
}

function CreateAccountDialog({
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
      title={employee ? `Buat akun ${employee.name}` : "Buat akun"}
      description="Akun admin outlet di outlet karyawan ini. Kata sandi sementara dibuat sistem setelah disimpan."
      action={createEmployeeAccountAction}
      onSuccess={(data) => onIssued({ ...data, title: "Akun karyawan dibuat" })}
      submitLabel="Buat akun"
    >
      {employee ? <input type="hidden" name="employeeId" value={employee.id} /> : null}
      <Field label="Email" htmlFor="account-email">
        <Input
          id="account-email"
          name="email"
          type="email"
          required
          autoComplete="off"
          className="h-11"
        />
      </Field>
    </FormDialog>
  );
}

function ResetPasswordDialog({
  target,
  onClose,
  onIssued,
}: {
  target: ResetTarget | null;
  onClose: () => void;
  onIssued: (issued: IssuedPassword & { title: string }) => void;
}) {
  return (
    <FormDialog<IssuedPassword>
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={target ? `Reset kata sandi ${target.name}` : "Reset kata sandi"}
      description="Sistem membuat kata sandi sementara baru dan sesi login yang sedang aktif langsung berakhir."
      action={resetPasswordAction}
      onSuccess={(data) => onIssued({ ...data, title: "Kata sandi direset" })}
      submitLabel="Reset kata sandi"
    >
      {target ? <input type="hidden" name="userId" value={target.userId} /> : null}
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
      {/* Hanya tertutup lewat tombol, supaya kata sandi tidak hilang sebelum dicatat. */}
      <DialogContent
        className="p-fib-3 sm:max-w-md"
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-fib-1 text-lg">
            <KeyRound className="size-5 text-primary" aria-hidden />
            {issued?.title}
          </DialogTitle>
          <DialogDescription>
            Berikan ke pemilik akun. Kata sandi ini hanya tampil sekali dan wajib diganti saat login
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
