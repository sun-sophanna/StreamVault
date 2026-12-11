import { useMemo, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { useTranslation } from "react-i18next";

interface Props<T extends { id: string }> {
  id: string;
  data: T[];
  columns: ColumnDef<T>[];
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  onOpen?: (row: T) => void;
}
interface SavedView {
  name: string;
  sorting: SortingState;
  filters: ColumnFiltersState;
  visibility: VisibilityState;
  search: string;
}

export function AdminTable<T extends { id: string }>({
  id,
  data,
  columns,
  bulkActions,
  onOpen,
}: Props<T>) {
  const { t } = useTranslation("admin");
  const key = `streamvault:table:${id}`;
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<ColumnFiltersState>([]);
  const [visibility, setVisibility] = useState<VisibilityState>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}") as VisibilityState;
    } catch {
      return {};
    }
  });
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [activeView, setActiveView] = useState("default");
  const [views, setViews] = useState<SavedView[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(`${key}:views`) ?? "[]",
      ) as SavedView[];
    } catch {
      return [];
    }
  });
  const saveView = () => {
    const name = window.prompt(t("workspace.viewName"))?.trim();
    if (!name) return;
    const next = [
      ...views.filter((item) => item.name !== name),
      { name, sorting, filters, visibility, search },
    ];
    setViews(next);
    setActiveView(name);
    localStorage.setItem(`${key}:views`, JSON.stringify(next));
  };
  const selectView = (name: string) => {
    const saved = views.find((item) => item.name === name);
    setActiveView(name);
    setSorting(saved?.sorting ?? []);
    setFilters(saved?.filters ?? []);
    setVisibility(saved?.visibility ?? {});
    setSearch(saved?.search ?? "");
  };
  const selectionColumn = useMemo<ColumnDef<T>>(
    () => ({
      id: "select",
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label={t("workspace.selectAll")}
          checked={table.getIsAllRowsSelected()}
          onChange={table.getToggleAllRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label={t("workspace.selectRow")}
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
          onClick={(event) => event.stopPropagation()}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    }),
    [t],
  );
  const table = useReactTable({
    data,
    columns: [selectionColumn, ...columns],
    state: {
      sorting,
      columnFilters: filters,
      columnVisibility: visibility,
      rowSelection: selection,
      globalFilter: search,
    },
    onSortingChange: (update) => {
      setActiveView("custom");
      setSorting(update);
    },
    onColumnFiltersChange: (update) => {
      setActiveView("custom");
      setFilters(update);
    },
    onColumnVisibilityChange: (update) => {
      setActiveView("custom");
      setVisibility((old) => {
        const next = typeof update === "function" ? update(old) : update;
        localStorage.setItem(key, JSON.stringify(next));
        return next;
      });
    },
    onRowSelectionChange: setSelection,
    onGlobalFilterChange: (value) => {
      setActiveView("custom");
      setSearch(value);
    },
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const selected = table.getSelectedRowModel().rows.map((row) => row.original);
  return (
    <div className="sv-admin-table-wrap">
      <div className="sv-admin-table-tools">
        <input
          className="sv-admin-input"
          value={search}
          onChange={(event) => {
            setActiveView("custom");
            setSearch(event.target.value);
          }}
          placeholder={t("workspace.searchRows")}
          aria-label={t("workspace.searchRows")}
        />
        <label>
          {t("workspace.savedView")}{" "}
          <select
            className="sv-admin-input"
            value={activeView}
            onChange={(event) => selectView(event.target.value)}
          >
            <option value="default">{t("workspace.defaultView")}</option>
            <option value="custom">{t("workspace.customView")}</option>
            {views.map((view) => (
              <option key={view.name} value={view.name}>
                {view.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="sv-admin-secondary" onClick={saveView}>
          {t("workspace.saveView")}
        </button>
        <details>
          <summary>{t("workspace.columns")}</summary>
          <div className="sv-admin-column-menu">
            {table
              .getAllLeafColumns()
              .filter((column) => column.getCanHide())
              .map((column) => (
                <label key={column.id}>
                  <input
                    type="checkbox"
                    checked={column.getIsVisible()}
                    onChange={column.getToggleVisibilityHandler()}
                  />{" "}
                  {typeof column.columnDef.header === "string"
                    ? column.columnDef.header
                    : column.id}
                </label>
              ))}
          </div>
        </details>
        {selected.length > 0 && (
          <div className="sv-admin-bulk">
            {t("workspace.selected", { count: selected.length })}
            {bulkActions?.(selected, () => {
              setSelection({});
              table.resetRowSelection();
            })}
          </div>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="sv-admin-table">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th key={header.id}>
                    <button
                      type="button"
                      disabled={!header.column.getCanSort()}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                      {header.column.getIsSorted() === "asc"
                        ? " ↑"
                        : header.column.getIsSorted() === "desc"
                          ? " ↓"
                          : ""}
                    </button>
                  </th>
                ))}
              </tr>
            ))}
            <tr>
              {table
                .getAllLeafColumns()
                .filter((column) => column.getIsVisible())
                .map((column) => (
                  <th key={column.id}>
                    {column.getCanFilter() &&
                    column.id !== "select" &&
                    column.id !== "actions" ? (
                      <input
                        className="sv-admin-input w-full min-w-24"
                        value={String(column.getFilterValue() ?? "")}
                        onChange={(event) =>
                          column.setFilterValue(event.target.value)
                        }
                        placeholder={t("workspace.filterColumn", {
                          column:
                            typeof column.columnDef.header === "string"
                              ? column.columnDef.header
                              : column.id,
                        })}
                        aria-label={t("workspace.filterColumn", {
                          column:
                            typeof column.columnDef.header === "string"
                              ? column.columnDef.header
                              : column.id,
                        })}
                      />
                    ) : null}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => onOpen?.(row.original)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onOpen?.(row.original);
                }}
                tabIndex={onOpen ? 0 : undefined}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.getRowModel().rows.length === 0 && (
        <p className="p-8 text-center text-muted">{t("workspace.empty")}</p>
      )}
    </div>
  );
}
