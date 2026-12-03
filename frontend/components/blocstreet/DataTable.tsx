"use client";
import { useState, type ReactNode } from "react";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import * as Select from "@radix-ui/react-select";

const SIZES = [10, 25, 50];
const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell" } as const;
type ColMeta = { right?: boolean; hideBelow?: keyof typeof HIDE };
const metaClass = (m: ColMeta | undefined) => `${m?.right ? "text-right" : ""} ${m?.hideBelow ? HIDE[m.hideBelow] : ""}`;
const btn = "inline-flex h-10 items-center justify-center rounded-full border border-line px-3.5 text-[13px] sm:h-9 sm:px-3 text-ink transition-colors hover:bg-sunken focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 disabled:pointer-events-none disabled:opacity-40";

/**
 * A sortable, paginated table. Sorting happens when a heading is clicked (aria-sort tells screen readers), and the footer shows which rows are on
 * screen, a rows-per-page choice and first, previous, next and last buttons. A new filter should reset to page one: change `resetKey` to do that.
 */
export function DataTable<T>({ data, columns, initialSort, empty, resetKey, label, pageSize = 10 }: {
  data: T[]; columns: ColumnDef<T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  initialSort?: SortingState; empty: ReactNode; resetKey?: string; label: string; pageSize?: number;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSort ?? []);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });
  const [seen, setSeen] = useState(resetKey);
  if (seen !== resetKey) { setSeen(resetKey); setPagination((p) => ({ ...p, pageIndex: 0 })); }

  const table = useReactTable({
    data, columns, state: { sorting, pagination },
    onSortingChange: setSorting, onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });

  if (data.length === 0) return <div className="rounded-input border border-dashed border-line p-4 text-[13px] text-muted">{empty}</div>;
  const total = data.length, { pageIndex, pageSize: size } = table.getState().pagination;
  const from = pageIndex * size + 1, to = Math.min(total, from + size - 1);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]" aria-label={label}>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="text-left text-xs text-muted">
                {hg.headers.map((h) => {
                  const dir = h.column.getIsSorted();
                  const align = metaClass(h.column.columnDef.meta as ColMeta | undefined);
                  return (
                    <th key={h.id} scope="col" aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : h.column.getCanSort() ? "none" : undefined} className={`border-b border-line py-2 pr-3 font-medium ${align}`}>
                      {h.isPlaceholder ? null : h.column.getCanSort() ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className="-my-2 whitespace-nowrap rounded px-0.5 py-2 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15">
                          {flexRender(h.column.columnDef.header, h.getContext())}{dir === "asc" ? " ↑" : dir === "desc" ? " ↓" : ""}
                        </button>
                      ) : flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} className="hover:bg-sunken/60">
                {r.getVisibleCells().map((c) => {
                  const align = metaClass(c.column.columnDef.meta as ColMeta | undefined);
                  return <td key={c.id} className={`border-b border-line py-2.5 pr-3 ${align}`}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-col gap-3 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
        <p className="tabular" role="status">{n(from)}–{n(to)} of {n(total)}</p>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:justify-end">
          <label className="flex items-center gap-2">
            <span id={`${label}-rows`}><span className="sm:hidden">Rows</span><span className="hidden sm:inline">Rows per page</span></span>
            <Select.Root value={String(size)} onValueChange={(v) => setPagination({ pageIndex: 0, pageSize: Number(v) })}>
              <Select.Trigger aria-labelledby={`${label}-rows`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-ink hover:bg-sunken focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/15 sm:h-9 sm:px-3">
                <Select.Value /><Select.Icon aria-hidden>▾</Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content position="popper" sideOffset={6} className="z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-input border border-line bg-surface p-1 shadow-raised">
                  <Select.Viewport>
                    {SIZES.map((s) => <Select.Item key={s} value={String(s)} className="flex min-h-10 cursor-pointer items-center rounded-lg px-3 text-[13px] text-ink outline-none data-[highlighted]:bg-sunken data-[state=checked]:font-semibold"><Select.ItemText>{s}</Select.ItemText></Select.Item>)}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </label>
          <div className="flex items-center gap-1.5" role="group" aria-label="Pages">
            <button type="button" className={`${btn} max-sm:hidden`} onClick={() => table.setPageIndex(0)} disabled={!table.getCanPreviousPage()} aria-label="First page">«</button>
            <button type="button" className={btn} onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page"><span className="sm:hidden">‹</span><span className="hidden sm:inline">Previous</span></button>
            <span className="tabular whitespace-nowrap px-1">{n(pageIndex + 1)} / {n(table.getPageCount())}</span>
            <button type="button" className={btn} onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page"><span className="sm:hidden">›</span><span className="hidden sm:inline">Next</span></button>
            <button type="button" className={`${btn} max-sm:hidden`} onClick={() => table.setPageIndex(table.getPageCount() - 1)} disabled={!table.getCanNextPage()} aria-label="Last page">»</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const n = (v: number) => v.toLocaleString("en");
