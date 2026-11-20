"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Check, Copy, KeyRound, Pencil, Plus, Trash2, UserSearch, UserX } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { Select } from "@/components/shared/select";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { SwitchField } from "@/components/shared/switch-field";
import { bodyCell, headCell } from "@/components/shared/table-styles";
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
  createAccountAction,
  deactivateAccountAction,
  deleteAccountAction,
  resetPasswordAction,
  updateAccountAction,
  type IssuedPassword,
} from "@/features/master/actions";
import { cn } from "@/lib/utils";
import type { OutletAccount } from "@/server/services/master-queries";

type Outlet = { id: number; name: string };

type AccountsViewProps = {
  accounts: OutletAccount[];
  outlets: Outlet[];
  superAdmins: { userId: number; name: string; email: string }[];
  currentUserId: number;
};

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; account: OutletAccount }
  | { kind: "reset"; account: OutletAccount }
  | { kind: "deactivate"; account: OutletAccount }
  | { kind: "delete"; account: OutletAccount }
  | null;

type Issued = IssuedPassword & { title: string };

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function AccountStatus({ account }: { account: OutletAccount }) {
  if (!account.active) return <StatusBadge tone="holiday" label="Nonaktif" />;
  if (account.mustChangePassword) return <StatusBadge tone="pending" label="Sandi sementara" />;
  return <StatusBadge tone="done" label="Aktif" />;
}

// Tombol tindakan satu akun: di tabel laptop hanya ikon (nama lengkap di aria-label dan keterangan
// saat disorot), di HP beserta teksnya. Akun nonaktif hanya bisa diaktifkan lagi lewat reset kata
// sandi.
const actionButton = "h-11 px-fib-2 lg:w-11 lg:px-0";

function AccountActions({
  account,
  onOpen,
  className,
}: {
  account: OutletAccount;
  onOpen: (state: DialogState) => void;
  className?: string;
}) {
  const resetLabel = account.active ? "Reset sandi" : "Aktifkan";
  return (
    <div className={cn("flex flex-wrap gap-fib-1 lg:flex-nowrap", className)}>
      <Button
        variant="outline"
        className={actionButton}
        aria-label={`Ubah ${account.name}`}
        title="Ubah"
        onClick={() => onOpen({ kind: "edit", account })}
      >
        <Pencil aria-hidden />
        <span className="lg:sr-only">Ubah</span>
      </Button>
      <Button
        variant="outline"
        className={actionButton}
        aria-label={`${resetLabel} ${account.name}`}
        title={account.active ? "Reset kata sandi" : "Aktifkan dengan kata sandi baru"}
        onClick={() => onOpen({ kind: "reset", account })}
      >
        <KeyRound aria-hidden />
        <span className="lg:sr-only">{resetLabel}</span>
      </Button>
      {account.active ? (
        <Button
          variant="outline"
          className={actionButton}
          aria-label={`Nonaktifkan ${account.name}`}
          title="Nonaktifkan"
          onClick={() => onOpen({ kind: "deactivate", account })}
        >
          <UserX aria-hidden />
          <span className="lg:sr-only">Nonaktifkan</span>
        </Button>
      ) : null}
      <Button
        variant="outline"
        className={cn(actionButton, "text-destructive hover:text-destructive")}
        aria-label={`Hapus ${account.name}`}
        title="Hapus"
        onClick={() => onOpen({ kind: "delete", account })}
      >
        <Trash2 aria-hidden />
        <span className="lg:sr-only">Hapus</span>
      </Button>
    </div>
  );
}

// Menu Akun: akun admin outlet (karyawan gerai yang mengirim rekap stok dan menerima kiriman),
// serta akun Super Admin.
export function AccountsView({ accounts, outlets, superAdmins, currentUserId }: AccountsViewProps) {
  const [outletFilter, setOutletFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const close = () => setDialog(null);

  const filtered = useMemo(
    () =>
      accounts.filter(
        (account) =>
          (outletFilter === "all" || String(account.warehouseId) === outletFilter) &&
          (showInactive || account.active),
      ),
    [accounts, outletFilter, showInactive],
  );

  return (
    <>
      <PageHeader title="Akun">
        <Button className="h-11 px-fib-2" onClick={() => setDialog({ kind: "create" })}>
          <Plus aria-hidden />
          Tambah akun
        </Button>
      </PageHeader>

      <SectionCard
        title="Akun admin outlet"
        action={
          <div className="flex flex-wrap items-center gap-fib-2">
            <SwitchField
              label="Tampilkan nonaktif"
              checked={showInactive}
              onChange={setShowInactive}
            />
            <Select
              aria-label="Filter outlet"
              value={outletFilter}
              onChange={(event) => setOutletFilter(event.target.value)}
              wrapperClassName="w-48"
            >
              <option value="all">Semua outlet</option>
              {outlets.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState plain icon={UserSearch} title="Belum ada akun admin outlet" />
        ) : (
          <>
            <table className="hidden w-full table-fixed border-collapse lg:table">
              <colgroup>
                {[25, 15, 26, 14, 20].map((width, index) => (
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
                    Email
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
                {filtered.map((account) => (
                  <tr key={account.userId} className="border-b">
                    <td className={bodyCell}>
                      <div className="flex items-center gap-fib-2">
                        <span
                          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-medium text-primary"
                          aria-hidden
                        >
                          {initials(account.name)}
                        </span>
                        <span className="truncate font-medium">{account.name}</span>
                      </div>
                    </td>
                    <td className={bodyCell}>{account.outlet}</td>
                    <td className={cn(bodyCell, "truncate")}>{account.email}</td>
                    <td className={bodyCell}>
                      <AccountStatus account={account} />
                    </td>
                    <td className={bodyCell}>
                      <AccountActions
                        account={account}
                        onOpen={setDialog}
                        className="justify-end"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col lg:hidden">
              {filtered.map((account) => (
                <li
                  key={account.userId}
                  className="flex flex-col gap-fib-2 border-b py-fib-2 last:border-0"
                >
                  <div className="flex items-start justify-between gap-fib-2">
                    <div className="flex min-w-0 flex-col gap-0.5 leading-tight">
                      <span className="truncate font-medium">{account.name}</span>
                      <span className="text-xs text-muted-foreground">{account.outlet}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {account.email}
                      </span>
                    </div>
                    <AccountStatus account={account} />
                  </div>
                  <AccountActions account={account} onOpen={setDialog} />
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <SectionCard title="Akun Super Admin">
        <ul className="flex flex-col">
          {superAdmins.map((admin) => (
            <li
              key={admin.userId}
              className="flex flex-wrap items-center justify-between gap-fib-2 border-b py-fib-2 last:border-0"
            >
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="font-medium">{admin.name}</span>
                <span className="truncate text-xs text-muted-foreground">{admin.email}</span>
              </div>
              {/* Kata sandi Super Admin hanya diganti oleh pemiliknya sendiri. */}
              {admin.userId === currentUserId ? (
                <Button asChild variant="outline" className="h-11 px-fib-2">
                  <Link href="/change-password">
                    <KeyRound aria-hidden />
                    Ganti kata sandi
                  </Link>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </SectionCard>

      <AccountFormDialog
        state={dialog?.kind === "create" || dialog?.kind === "edit" ? dialog : null}
        outlets={outlets}
        onClose={close}
        onIssued={setIssued}
      />
      <ResetPasswordDialog
        account={dialog?.kind === "reset" ? dialog.account : null}
        onClose={close}
        onIssued={setIssued}
      />
      <IssuedPasswordDialog issued={issued} onClose={() => setIssued(null)} />
      <ConfirmDialog
        open={dialog?.kind === "deactivate"}
        onOpenChange={(open) => !open && close()}
        title="Nonaktifkan akun?"
        description={
          dialog?.kind === "deactivate"
            ? `Akun ${dialog.account.name} langsung tidak bisa dipakai, termasuk yang sedang login. Riwayat isiannya tetap tersimpan.`
            : ""
        }
        confirmLabel="Nonaktifkan"
        destructive
        onConfirm={async () => {
          if (dialog?.kind !== "deactivate") return { ok: true, data: undefined };
          const result = await deactivateAccountAction(dialog.account.userId);
          if (result.ok) toast.success(`Akun ${dialog.account.name} dinonaktifkan.`);
          return result;
        }}
      />
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(open) => !open && close()}
        title={dialog?.kind === "delete" ? `Hapus akun ${dialog.account.name}?` : "Hapus akun?"}
        description="Akun yang sudah pernah dipakai mencatat data dinonaktifkan, bukan dihapus, supaya riwayatnya tetap utuh."
        confirmLabel="Hapus"
        destructive
        onConfirm={async () => {
          if (dialog?.kind !== "delete") return { ok: true, data: undefined };
          const { account } = dialog;
          const result = await deleteAccountAction(account.userId);
          if (!result.ok) return result;
          toast.success(
            result.data.outcome === "deleted"
              ? `Akun ${account.name} dihapus.`
              : `Akun ${account.name} sudah punya riwayat, jadi dinonaktifkan.`,
          );
          return { ok: true, data: undefined };
        }}
      />
    </>
  );
}

function AccountFormDialog({
  state,
  outlets,
  onClose,
  onIssued,
}: {
  state: { kind: "create" } | { kind: "edit"; account: OutletAccount } | null;
  outlets: Outlet[];
  onClose: () => void;
  onIssued: (issued: Issued) => void;
}) {
  const account = state?.kind === "edit" ? state.account : null;
  return (
    <FormDialog<IssuedPassword | undefined>
      open={state !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={account ? `Ubah akun ${account.name}` : "Tambah akun admin outlet"}
      action={account ? updateAccountAction : createAccountAction}
      onSuccess={(data) => {
        if (data) onIssued({ ...data, title: "Akun dibuat" });
      }}
      submitLabel={account ? "Simpan perubahan" : "Buat akun"}
      successMessage={account ? "Akun disimpan." : "Akun dibuat."}
    >
      {account ? <input type="hidden" name="userId" value={account.userId} /> : null}
      <Field label="Nama" htmlFor="account-name">
        <Input
          id="account-name"
          name="name"
          defaultValue={account?.name}
          required
          autoComplete="off"
          className="h-11"
        />
      </Field>
      <Field label="Outlet" htmlFor="account-outlet">
        <Select
          id="account-outlet"
          name="warehouseId"
          defaultValue={account?.warehouseId ?? ""}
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
        </Select>
      </Field>
      {account ? null : (
        <Field
          label="Email"
          htmlFor="account-email"
          hint="Kata sandi sementara dibuat otomatis dan wajib diganti saat login pertama."
        >
          <Input
            id="account-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            className="h-11"
          />
        </Field>
      )}
    </FormDialog>
  );
}

function ResetPasswordDialog({
  account,
  onClose,
  onIssued,
}: {
  account: OutletAccount | null;
  onClose: () => void;
  onIssued: (issued: Issued) => void;
}) {
  const reactivate = account !== null && !account.active;
  return (
    <FormDialog<IssuedPassword>
      open={account !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        account
          ? `${reactivate ? "Aktifkan akun" : "Reset kata sandi"} ${account.name}`
          : "Reset kata sandi"
      }
      description={
        reactivate
          ? "Akun aktif kembali dengan kata sandi sementara yang baru."
          : "Sesi login yang sedang aktif akan berakhir."
      }
      action={resetPasswordAction}
      onSuccess={(data) =>
        onIssued({ ...data, title: reactivate ? "Akun diaktifkan" : "Kata sandi direset" })
      }
      submitLabel={reactivate ? "Aktifkan akun" : "Reset kata sandi"}
    >
      {account ? <input type="hidden" name="userId" value={account.userId} /> : null}
    </FormDialog>
  );
}

// Kata sandi sementara hanya tampil sekali, tepat setelah dibuat. Setelah ditutup tidak bisa dilihat lagi.
function IssuedPasswordDialog({ issued, onClose }: { issued: Issued | null; onClose: () => void }) {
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
            Hanya tampil sekali. Wajib diganti saat login pertama.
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
