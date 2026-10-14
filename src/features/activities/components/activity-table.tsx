"use client";

import { Fragment, useMemo, useState } from "react";
import { ArrowRight, FileDown, History, Search, SlidersHorizontal } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/native-select";
import { Pagination } from "@/components/shared/pagination";
import { SectionCard } from "@/components/shared/section-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Warehouse } from "@/config/warehouses";
import { ActionBadge, actionLabel } from "@/features/activities/components/action-badge";
import type { Activity } from "@/features/activities/types";
import { downloadCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

const headCell =
  "h-[3.4375rem] px-fib-2 text-left text-xs font-medium first:rounded-l-lg last:rounded-r-lg";
const bodyCell = "px-fib-2 py-fib-2 align-top text-sm";
const toolButton =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border bg-card px-fib-2 text-sm font-medium whitespace-nowrap shadow-xs transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-50";

type ActivityTableProps = {
  activities: Activity[];
  warehouses: Warehouse[];
  dataTypes: string[];
};

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function UserAvatar({ name, small }: { name: string; small?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-medium text-primary",
        small ? "size-6 text-[0.625rem]" : "size-9 text-xs",
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

// Nilai lama menjadi nilai baru, ditambah alasan bila ada.
function ChangeCell({ activity }: { activity: Activity }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {activity.oldValue ? (
          <>
            <span className="text-muted-foreground line-through">{activity.oldValue}</span>
            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-label="menjadi" />
          </>
        ) : null}
        <span className="font-medium">{activity.newValue ?? "-"}</span>
      </p>
      {activity.reason ? (
        <p className="text-xs text-muted-foreground">Alasan: {activity.reason}</p>
      ) : null}
    </div>
  );
}

// Mengelompokkan baris yang berurutan menurut harinya.
function groupByDay(activities: Activity[]) {
  const groups: { day: string; items: Activity[] }[] = [];
  for (const activity of activities) {
    const last = groups.at(-1);
    if (last && last.day === activity.dayLabel) last.items.push(activity);
    else groups.push({ day: activity.dayLabel, items: [activity] });
  }
  return groups;
}

export function ActivityTable({ activities, warehouses, dataTypes }: ActivityTableProps) {
  const [query, setQuery] = useState("");
  const [warehouse, setWarehouse] = useState("all");
  const [dataType, setDataType] = useState("all");
  const [user, setUser] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  // Di HP filter dilipat supaya daftar langsung terlihat.
  const [filtersOpen, setFiltersOpen] = useState(false);

  const users = useMemo(
    () => [...new Set(activities.map((activity) => activity.user))],
    [activities],
  );
  const warehouseName = (slug: string) =>
    warehouses.find((item) => item.slug === slug)?.name ?? slug;

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return activities.filter(
      (activity) =>
        (warehouse === "all" || activity.warehouse === warehouse) &&
        (dataType === "all" || activity.dataType === dataType) &&
        (user === "all" || activity.user === user) &&
        (from === "" || activity.dateKey >= from) &&
        (to === "" || activity.dateKey <= to) &&
        (keyword === "" ||
          [activity.subject, activity.oldValue, activity.newValue, activity.reason]
            .filter(Boolean)
            .some((text) => text!.toLowerCase().includes(keyword))),
    );
  }, [activities, query, warehouse, dataType, user, from, to]);

  const groups = groupByDay(filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
  // Jumlah filter yang sedang dipakai, di luar pencarian.
  const activeFilterCount = [
    warehouse !== "all",
    dataType !== "all",
    user !== "all",
    from !== "",
    to !== "",
  ].filter(Boolean).length;
  const filterActive = query !== "" || activeFilterCount > 0;

  // Setiap perubahan filter mengembalikan daftar ke halaman pertama.
  function change<Value>(setter: (value: Value) => void) {
    return (value: Value) => {
      setter(value);
      setPage(1);
    };
  }

  function resetFilters() {
    setQuery("");
    setWarehouse("all");
    setDataType("all");
    setUser("all");
    setFrom("");
    setTo("");
    setPage(1);
  }

  function handleExport() {
    downloadCsv("activities.csv", [
      [
        "Waktu",
        "Pengguna",
        "Gudang",
        "Jenis data",
        "Aksi",
        "Data",
        "Nilai lama",
        "Nilai baru",
        "Alasan",
      ],
      ...filtered.map((activity) => [
        activity.timeLabel,
        activity.user,
        warehouseName(activity.warehouse),
        activity.dataType,
        actionLabel[activity.action],
        activity.subject,
        activity.oldValue ?? "",
        activity.newValue ?? "",
        activity.reason ?? "",
      ]),
    ]);
  }

  return (
    <SectionCard
      title="Riwayat"
      action={
        <p className="text-sm text-muted-foreground">
          {filtered.length} dari {activities.length} catatan
        </p>
      }
    >
      <div className="flex flex-col gap-fib-2">
        <div className="flex gap-fib-1">
          <div className="relative min-w-0 flex-1 lg:max-w-80">
            <Input
              type="search"
              value={query}
              onChange={(event) => change(setQuery)(event.target.value)}
              placeholder="Cari data, nilai, atau alasan"
              aria-label="Cari riwayat"
              className="h-11 pr-10"
            />
            <Search
              className="pointer-events-none absolute top-1/2 right-fib-2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          </div>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="activity-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            className={cn(
              toolButton,
              "lg:hidden",
              activeFilterCount > 0 && "border-primary text-primary",
            )}
          >
            <SlidersHorizontal className="size-4" aria-hidden />
            Filter
            {activeFilterCount > 0 ? <span>({activeFilterCount})</span> : null}
          </button>
          <div className="hidden flex-1 lg:block" />
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            aria-label="Ekspor riwayat"
            className={toolButton}
          >
            <FileDown className="size-4" aria-hidden />
            <span className="hidden sm:inline">Ekspor</span>
          </button>
        </div>

        <div
          id="activity-filters"
          className={cn(
            "grid-cols-2 gap-fib-2 lg:grid lg:grid-cols-5",
            filtersOpen ? "grid" : "hidden",
          )}
        >
          <div className="flex flex-col gap-fib-1">
            <Label htmlFor="activity-warehouse">Gudang</Label>
            <NativeSelect
              id="activity-warehouse"
              value={warehouse}
              onChange={(event) => change(setWarehouse)(event.target.value)}
            >
              <option value="all">Semua gudang</option>
              {warehouses.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-fib-1">
            <Label htmlFor="activity-type">Jenis data</Label>
            <NativeSelect
              id="activity-type"
              value={dataType}
              onChange={(event) => change(setDataType)(event.target.value)}
            >
              <option value="all">Semua jenis</option>
              {dataTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="col-span-2 flex flex-col gap-fib-1 lg:col-span-1">
            <Label htmlFor="activity-user">Pengguna</Label>
            <NativeSelect
              id="activity-user"
              value={user}
              onChange={(event) => change(setUser)(event.target.value)}
            >
              <option value="all">Semua pengguna</option>
              {users.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-fib-1">
            <Label htmlFor="activity-from">Dari tanggal</Label>
            <Input
              id="activity-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => change(setFrom)(event.target.value)}
              className="h-11"
            />
          </div>
          <div className="flex flex-col gap-fib-1">
            <Label htmlFor="activity-to">Sampai tanggal</Label>
            <Input
              id="activity-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => change(setTo)(event.target.value)}
              className="h-11"
            />
          </div>
        </div>

        {filterActive ? (
          <button
            type="button"
            onClick={resetFilters}
            className="h-9 self-start rounded-lg px-fib-1 text-sm font-medium text-primary transition-colors hover:bg-primary-soft"
          >
            Hapus filter
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          plain
          icon={History}
          title="Tidak ada riwayat yang cocok"
          description="Coba longgarkan filter atau ganti kata kunci."
        />
      ) : (
        <>
          {/* Laptop: tabel, dikelompokkan per hari */}
          <table className="hidden w-full border-collapse lg:table">
            <thead>
              <tr className="bg-surface">
                <th scope="col" className={cn(headCell, "w-20")}>
                  Jam
                </th>
                <th scope="col" className={headCell}>
                  Data
                </th>
                <th scope="col" className={headCell}>
                  Aksi
                </th>
                <th scope="col" className={cn(headCell, "w-[38.2%]")}>
                  Perubahan
                </th>
                <th scope="col" className={headCell}>
                  Pengguna
                </th>
                <th scope="col" className={headCell}>
                  Gudang
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group.day}>
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={6}
                      className="border-b px-fib-2 pt-fib-3 pb-fib-1 text-left text-sm font-semibold"
                    >
                      {group.day}
                    </th>
                  </tr>
                  {group.items.map((activity) => (
                    <tr
                      key={activity.id}
                      className="border-b transition-colors hover:bg-surface/60"
                    >
                      <td className={cn(bodyCell, "text-muted-foreground")}>
                        {activity.clockLabel}
                      </td>
                      <td className={bodyCell}>
                        <p className="font-medium">{activity.subject}</p>
                        <p className="text-xs text-muted-foreground">{activity.dataType}</p>
                      </td>
                      <td className={bodyCell}>
                        <ActionBadge action={activity.action} />
                      </td>
                      <td className={bodyCell}>
                        <ChangeCell activity={activity} />
                      </td>
                      <td className={bodyCell}>
                        <span className="flex items-center gap-fib-1">
                          <UserAvatar name={activity.user} />
                          {activity.user}
                        </span>
                      </td>
                      <td className={bodyCell}>{warehouseName(activity.warehouse)}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>

          {/* HP: daftar per hari. Yang berubah ditulis lebih dulu, siapa dan kapan menyusul. */}
          <div className="flex flex-col gap-fib-3 lg:hidden">
            {groups.map((group) => (
              <section key={group.day} aria-label={group.day}>
                <h3 className="border-b pb-fib-1 text-sm">{group.day}</h3>
                <ul className="flex flex-col">
                  {group.items.map((activity) => (
                    <li
                      key={activity.id}
                      className="flex flex-col gap-fib-1 border-b py-fib-2 last:border-0 last:pb-0"
                    >
                      <div className="flex items-start justify-between gap-fib-2">
                        <div className="min-w-0 leading-tight">
                          <p className="font-medium">{activity.subject}</p>
                          <p className="text-xs text-muted-foreground">
                            {activity.dataType} · {warehouseName(activity.warehouse)}
                          </p>
                        </div>
                        <ActionBadge action={activity.action} />
                      </div>
                      <div className="text-sm">
                        <ChangeCell activity={activity} />
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <UserAvatar name={activity.user} small />
                        {activity.user} · {activity.clockLabel}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filtered.length}
            onPageChange={setPage}
          />
        </>
      )}
    </SectionCard>
  );
}
