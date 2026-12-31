import { useId, useMemo, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Search,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "../ui/popover";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Skeleton } from "../ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { EmptyState } from "./EmptyState";

export interface DataTableProps<T extends { id: string }> {
  data: T[];
  columns: ColumnDef<T>[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  filterableColumns?: string[];
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  showSearch?: boolean;
  showPagination?: boolean;
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  visibilityStorageKey?: string;
}

export function DataTable<T extends { id: string }>({
  data,
  columns,
  loading = false,
  error = false,
  onRetry,
  filterableColumns = [],
  bulkActions,
  onRowClick,
  pageSize = 10,
  emptyTitle,
  emptyDescription,
  showSearch = true,
  showPagination = true,
  selectedIds,
  onSelectedIdsChange,
  visibilityStorageKey,
}: DataTableProps<T>) {
  const { t, i18n } = useTranslation("admin");
  const columnControlId = useId();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [visibility, setVisibility] = useState<VisibilityState>(() => {
    if (!visibilityStorageKey) return {};
    try {
      return JSON.parse(
        localStorage.getItem(visibilityStorageKey) ?? "{}",
      ) as VisibilityState;
    } catch {
      return {};
    }
  });
  const [internalSelection, setInternalSelection] = useState<RowSelectionState>(
    {},
  );
  const selection = selectedIds
    ? Object.fromEntries(selectedIds.map((id) => [id, true]))
    : internalSelection;
  const updateSelection = (
    update: RowSelectionState | ((old: RowSelectionState) => RowSelectionState),
  ) => {
    const next = typeof update === "function" ? update(selection) : update;
    if (onSelectedIdsChange)
      onSelectedIdsChange(Object.keys(next).filter((id) => next[id]));
    else setInternalSelection(next);
  };
  const [search, setSearch] = useState("");
  const selectionColumn = useMemo<ColumnDef<T>>(
    () => ({
      id: "select",
      enableHiding: false,
      enableSorting: false,
      header: ({ table }) => (
        <Checkbox
          aria-label={t("workspace.selectAll")}
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(checked) =>
            table.toggleAllPageRowsSelected(checked === true)
          }
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={t("workspace.selectRow")}
          checked={row.getIsSelected()}
          onCheckedChange={(checked) => row.toggleSelected(checked === true)}
          onClick={(event) => event.stopPropagation()}
        />
      ),
    }),
    [t],
  );
  const allColumns = useMemo(
    () => [selectionColumn, ...columns],
    [selectionColumn, columns],
  );
  const table = useReactTable({
    data,
    columns: allColumns,
    getRowId: (row) => row.id,
    state: {
      sorting,
      columnFilters,
      columnVisibility: visibility,
      rowSelection: selection,
      globalFilter: search,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: (update) =>
      setVisibility((old) => {
        const next = typeof update === "function" ? update(old) : update;
        if (visibilityStorageKey)
          localStorage.setItem(visibilityStorageKey, JSON.stringify(next));
        return next;
      }),
    onRowSelectionChange: updateSelection,
    onGlobalFilterChange: setSearch,
    initialState: { pagination: { pageSize } },
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });
  const selected = table.getSelectedRowModel().rows.map((row) => row.original);
  const clear = () => table.resetRowSelection();
  const locale = i18n.language.startsWith("en") ? "en-US" : "km-KH";
  const setColumnVisible = (id: string, checked: boolean) => {
    setVisibility((old) => {
      const next = { ...old, [id]: checked };
      if (visibilityStorageKey)
        localStorage.setItem(visibilityStorageKey, JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-3 text-card-foreground shadow-sm sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        {showSearch && (
          <div className="relative min-w-48 flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label={t("workspace.searchRows")}
              placeholder={t("workspace.searchRows")}
              value={search}
              onChange={(event) => table.setGlobalFilter(event.target.value)}
              className="pl-10"
            />
          </div>
        )}
        {filterableColumns.map((id) => {
          const column = table.getColumn(id);
          return column ? (
            <Input
              key={id}
              className="w-36"
              aria-label={t("workspace.filterColumn", { column: id })}
              placeholder={t("workspace.filterColumn", { column: id })}
              value={String(column.getFilterValue() ?? "")}
              onChange={(event) => column.setFilterValue(event.target.value)}
            />
          ) : null;
        })}
        <Popover>
          <PopoverTrigger render={<Button variant="outline" />}>
            <Columns3 className="size-4" />
            {t("workspace.columns")}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 p-3">
            <PopoverTitle className="mb-2">
              {t("workspace.columns")}
            </PopoverTitle>
            {table
              .getAllLeafColumns()
              .filter((column) => column.getCanHide())
              .map((column) => (
                <div
                  key={column.id}
                  className="flex items-center gap-2 rounded-md px-1 py-1.5 hover:bg-accent"
                >
                  <Checkbox
                    id={`${columnControlId}-${column.id}`}
                    checked={column.getIsVisible()}
                    onCheckedChange={(checked) =>
                      setColumnVisible(column.id, checked === true)
                    }
                  />
                  <Label
                    htmlFor={`${columnControlId}-${column.id}`}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    {typeof column.columnDef.header === "string"
                      ? column.columnDef.header
                      : column.id}
                  </Label>
                </div>
              ))}
          </PopoverContent>
        </Popover>
      </div>
      {selected.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted p-2 text-sm"
          role="status"
        >
          <span>{t("workspace.selected", { count: selected.length })}</span>
          {bulkActions?.(selected, clear)}
          <Button size="sm" variant="ghost" onClick={clear}>
            {t("adminComponents.clearSelection")}
          </Button>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader className="bg-muted/40">
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={header.column.getToggleSortingHandler()}
                        aria-label={t("adminComponents.sortBy", {
                          column:
                            typeof header.column.columnDef.header === "string"
                              ? header.column.columnDef.header
                              : header.column.id,
                        })}
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        {header.column.getIsSorted() === "asc" ? (
                          <ArrowUp className="size-3" />
                        ) : header.column.getIsSorted() === "desc" ? (
                          <ArrowDown className="size-3" />
                        ) : (
                          <ArrowUpDown className="size-3" />
                        )}
                      </Button>
                    ) : (
                      flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: Math.min(pageSize, 5) }, (_, row) => (
                <TableRow key={row}>
                  {table.getVisibleLeafColumns().map((column) => (
                    <TableCell key={column.id}>
                      <Skeleton className="h-5 w-24" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : error ? (
              <TableRow>
                <TableCell colSpan={table.getVisibleLeafColumns().length}>
                  <div role="alert" className="space-y-2 p-6 text-center">
                    <p>{t("adminComponents.loadError")}</p>
                    {onRetry && (
                      <Button variant="outline" onClick={onRetry}>
                        {t("adminComponents.retry")}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? "selected" : undefined}
                  onClick={() => onRowClick?.(row.original)}
                  onKeyDown={(event) => {
                    if (
                      onRowClick &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();
                      onRowClick(row.original);
                    }
                  }}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={onRowClick ? "cursor-pointer" : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={table.getVisibleLeafColumns().length}>
                  <EmptyState
                    title={emptyTitle ?? t("workspace.empty")}
                    description={emptyDescription}
                  />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {showPagination && !loading && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>
            {t("adminComponents.rows", {
              count: table.getFilteredRowModel().rows.length,
            })}
          </span>
          <div className="flex items-center gap-2">
            <span>
              {t("adminComponents.page", {
                current: new Intl.NumberFormat(locale).format(
                  table.getState().pagination.pageIndex + 1,
                ),
                total: new Intl.NumberFormat(locale).format(
                  Math.max(table.getPageCount(), 1),
                ),
              })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            >
              {t("adminComponents.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            >
              {t("adminComponents.next")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
