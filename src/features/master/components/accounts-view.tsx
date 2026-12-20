"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Check,
  Copy,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  UserSearch,
  UserX,
} from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { SectionTabs } from "@/components/shared/section-tabs";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Field } from "@/components/shared/field";
import { FormDialog } from "@/components/shared/form-dialog";
import { Select } from "@/components/shared/select";
import { SectionCard } from "@/components/shared/section-card";
import { CardCount } from "@/components/shared/card-count";
import { StatusBadge } from "@/components/shared/status-badge";
import { SwitchField } from "@/components/shared/switch-field";
import {
  bodyCell,
  headCell,
  headRow,
  rowAction,
  statusCell,
} from "@/components/shared/table-styles";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { nameInitials } from "@/lib/person-name";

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

function AccountStatus({ account }: { account: OutletAccount }) {
  if (!account.active) return <StatusBadge tone="holiday" label="Nonaktif" />;
  if (account.mustChangePassword) return <StatusBadge tone="pending" label="Sandi sementara" />;
  return <StatusBadge tone="done" label="Aktif" />;
}

// Tindakan satu akun: Ubah dan Reset sandi (atau Aktifkan) selalu terlihat dengan katanya.
// Tindakan yang jarang dan berisiko (Nonaktifkan, Hapus) ada di menu "Lainnya". Akun nonaktif
// hanya bisa diaktifkan lagi lewat reset kata sandi.
function AccountActions({
  account,
  onOpen,
  className,
}: {
  account: OutletAccount;
  onOpen: (state: DialogState) => void;
  className?: string;
}) {
  // Satu tombol terlihat untuk tindakan yang paling sering: Ubah untuk akun aktif, Aktifkan untuk
  // akun nonaktif. Tindakan yang jarang (reset sandi, nonaktifkan, hapus) ada di menu "…".
  return (
    <div className={cn("flex flex-nowrap items-center gap-fib-1", className)}>
      {account.active ? (
        <button
          type="button"
          className={rowAction}
          aria-label={`Ubah ${account.name}`}
          onClick={() => onOpen({ kind: "edit", account })}
        >
          <Pencil aria-hidden />
          Ubah
        </button>
      ) : (
        <button
          type="button"
          className={rowAction}
          aria-label={`Aktifkan ${account.name}`}
          title="Aktifkan dengan kata sandi baru"
          onClick={() => onOpen({ kind: "reset", account })}
        >
          <KeyRound aria-hidden />
          Aktifkan
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="h-11 w-11 px-0"
            aria-label={`Lainnya untuk ${account.name}`}
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {account.active ? (
            <DropdownMenuItem onSelect={() => onOpen({ kind: "reset", account })}>
              <KeyRound aria-hidden />
              Reset kata sandi
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => onOpen({ kind: "edit", account })}>
              <Pencil aria-hidden />
              Ubah
            </DropdownMenuItem>
          )}
          {account.active ? (
            <DropdownMenuItem onSelect={() => onOpen({ kind: "deactivate", account })}>
              <UserX aria-hidden />
              Nonaktifkan
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => onOpen({ kind: "delete", account })}
          >
            <Trash2 aria-hidden />
            Hapus
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
      <PageHeader title="Data Master">
        <Button className="h-11 px-fib-2" onClick={() => setDialog({ kind: "create" })}>
          <Plus aria-hidden />
          Tambah akun
        </Button>
      </PageHeader>
      <SectionTabs section="master" />

      <SectionCard
        title="Akun admin outlet"
        action={<CardCount items={[{ value: filtered.length, label: "akun" }]} />}
      >
        {/* Saringan di bawah judul seperti daftar Barang: pilihan di kiri, sakelar di sebelahnya. */}
        <div className="flex flex-col gap-fib-2 sm:flex-row sm:items-center">
          <Select
            aria-label="Saring outlet"
            value={outletFilter}
            onChange={(event) => setOutletFilter(event.target.value)}
            wrapperClassName="sm:w-52"
          >
            <option value="all">Semua outlet</option>
            {outlets.map((outlet) => (
              <option key={outlet.id} value={outlet.id}>
                {outlet.name}
              </option>
            ))}
          </Select>
          <SwitchField
            label="Tampilkan nonaktif"
            checked={showInactive}
            onChange={setShowInactive}
            className="w-fit"
          />
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            plain
            icon={UserSearch}
            title={
              accounts.length === 0
                ? "Belum ada akun admin outlet"
                : showInactive || outletFilter !== "all"
                  ? "Tidak ada akun yang cocok"
                  : "Semua akun admin outlet nonaktif"
            }
          />
        ) : (
          <>
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                {[25, 12, 29, 19, 15].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className={headRow}>
                  <th scope="col" className={headCell}>
                    Nama
                  </th>
                  <th scope="col" className={headCell}>
                    Outlet
                  </th>
                  <th scope="col" className={headCell}>
                    Email
                  </th>
                  <th scope="col" className={cn(headCell, statusCell)}>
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
                          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-latte text-xs font-medium text-latte-foreground"
                          aria-hidden
                        >
                          {nameInitials(account.name)}
                        </span>
                        <span className="min-w-0 font-medium break-words">{account.name}</span>
                      </div>
                    </td>
                    <td className={bodyCell}>{account.outlet}</td>
                    <td className={cn(bodyCell, "[overflow-wrap:anywhere]")}>{account.email}</td>
                    <td className={cn(bodyCell, statusCell)}>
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
              : `Akun ${account.name} dinonaktifkan.`,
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
          <DialogDescription>Hanya tampil sekali.</DialogDescription>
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
