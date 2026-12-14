import { Fragment, ReactNode, useState, useMemo, useRef, useEffect, useCallback, CSSProperties, MouseEvent } from 'react';
import { Search, ChevronDown, ChevronUp, ChevronRight, ListFilter, LayoutGrid, Columns } from 'lucide-react';

export interface DataTableColumn<T = Record<string, unknown>> {
  key?: string;
  sortKey?: string;
  title: string;
  render?: (row: T) => ReactNode;
  cellClassName?: string;
  className?: string;
}

export type DataTableRow = Record<string, unknown> & { id?: string | number };

export interface DataTableProps<T extends DataTableRow = DataTableRow> {
  columns: DataTableColumn<T>[];
  data: T[];
  onRowClick?: (row: T) => void;
  isLoading?: boolean;
  groupBy?: string | null;
  defaultVisibleKeys?: string[] | null;
}

type SortConfig = { key: string | null; direction: 'asc' | 'desc' };

function getNestedValue(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>(
    (acc, part) => (acc == null ? acc : (acc as Record<string, unknown>)[part]),
    obj
  );
}

function colKeyOf<T>(col: DataTableColumn<T>, idx: number): string {
  return col.key ?? col.sortKey ?? col.title ?? String(idx);
}

export default function DataTable<T extends DataTableRow = DataTableRow>({
  columns,
  data,
  onRowClick,
  isLoading = false,
  groupBy = null,
  defaultVisibleKeys = null,
}: DataTableProps<T>) {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: null, direction: 'asc' });
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const [visibleKeys, setVisibleKeys] = useState<string[]>(
    defaultVisibleKeys ?? columns.map((col, i) => colKeyOf(col, i))
  );
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState<boolean>(false);
  const columnPickerRef = useRef<HTMLDivElement | null>(null);

  const rowsPerPage = pageSize;

  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [activeResizingCol, setActiveResizingCol] = useState<string | null>(null);
  const resizingColRef = useRef<string | null>(null);
  const startXRef = useRef<number>(0);
  const startWidthRef = useRef<number>(0);

  const handleResizeStart = (e: MouseEvent, colKey: string) => {
    e.stopPropagation();
    setIsResizing(true);
    setActiveResizingCol(colKey);
    resizingColRef.current = colKey;
    startXRef.current = e.clientX;
    const thElement = (e.target as HTMLElement).closest('th');
    startWidthRef.current = thElement ? thElement.getBoundingClientRect().width : 0;
    document.body.style.setProperty('cursor', 'col-resize', 'important');
    document.body.style.setProperty('user-select', 'none');
  };

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: globalThis.MouseEvent) => {
      e.preventDefault();
      const deltaX = e.clientX - startXRef.current;
      const newWidth = Math.max(50, startWidthRef.current + deltaX);
      const colKey = resizingColRef.current;
      if (colKey) {
        setColumnWidths(prev => ({ ...prev, [colKey]: newWidth }));
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      setActiveResizingCol(null);
      resizingColRef.current = null;
      document.body.style.removeProperty('cursor');
      document.body.style.removeProperty('user-select');
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  useEffect(() => {
    function handleClickOutside(event: globalThis.MouseEvent) {
      if (columnPickerRef.current && !columnPickerRef.current.contains(event.target as Node)) {
        setIsColumnPickerOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const visibleColumns = useMemo(
    () => columns.filter((col, i) => visibleKeys.includes(colKeyOf(col, i))),
    [columns, visibleKeys]
  );

  const toggleColumn = (key: string) => {
    setVisibleKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const filteredData = useMemo(() => {
    if (!searchQuery) return data;
    const lowerQuery = searchQuery.toLowerCase();
    return data.filter(row => {
      return Object.values(row).some(val => {
        if (val == null) return false;
        if (typeof val === 'object') {
          return Object.values(val as Record<string, unknown>).some(nested =>
            String(nested).toLowerCase().includes(lowerQuery)
          );
        }
        return String(val).toLowerCase().includes(lowerQuery);
      });
    });
  }, [data, searchQuery]);

  const sortedData = useMemo(() => {
    const items: T[] = [...filteredData];
    if (sortConfig.key !== null) {
      const key = sortConfig.key;
      items.sort((a, b) => {
        let aVal: unknown = a[key];
        let bVal: unknown = b[key];
        if (key.includes('.')) {
          aVal = getNestedValue(a, key);
          bVal = getNestedValue(b, key);
        }
        if (aVal == null) return 1;
        if (bVal == null) return -1;
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return items;
  }, [filteredData, sortConfig]);

  const groupedData = useMemo<Record<string, T[]> | null>(() => {
    if (!groupBy) return null;
    return sortedData.reduce<Record<string, T[]>>((acc, row) => {
      let groupKey: unknown = row[groupBy];
      if (groupBy.includes('.')) {
        groupKey = getNestedValue(row, groupBy);
      }
      const key = String(groupKey ?? 'Unassigned');
      if (!acc[key]) acc[key] = [];
      acc[key].push(row);
      return acc;
    }, {});
  }, [sortedData, groupBy]);

  const currentData = useMemo<T[]>(() => {
    if (groupBy) return sortedData;
    const start = (currentPage - 1) * rowsPerPage;
    return sortedData.slice(start, start + rowsPerPage);
  }, [sortedData, currentPage, groupBy, rowsPerPage]);

  const totalPages = Math.ceil(sortedData.length / rowsPerPage);

  const handleSort = useCallback((key: string | undefined) => {
    if (!key) return;
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
    setCurrentPage(1);
  }, []);

  const toggleGroup = (groupKey: string) => {
    setCollapsedGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(groupKey)) newSet.delete(groupKey);
      else newSet.add(groupKey);
      return newSet;
    });
  };

  if (isLoading) {
    return (
      <div className="frappe-card w-full overflow-hidden shadow-sm border border-gray-200">
        <div className="p-12 flex flex-col items-center justify-center gap-4 text-gray-500">
          <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
          <span className="text-sm font-medium animate-pulse">Fetching records...</span>
        </div>
      </div>
    );
  }

  const widthStyle = (colKey: string): CSSProperties => {
    const w = columnWidths[colKey];
    if (!w) return {};
    return { width: `${w}px`, minWidth: `${w}px`, maxWidth: `${w}px` };
  };

  const renderRow = (row: T, rowIdx: string | number) => (
    <tr
      key={row.id ?? rowIdx}
      className={`bg-white hover:bg-blue-50/50 transition-colors border-b border-gray-100 last:border-0 ${onRowClick ? 'cursor-pointer' : ''}`}
      onClick={() => onRowClick?.(row)}
    >
      {visibleColumns.map((col, colIdx) => {
        const k = colKeyOf(col, colIdx);
        const w = columnWidths[k];
        return (
          <td
            key={k}
            className={`px-4 py-3 whitespace-nowrap align-middle ${col.cellClassName ?? ''} ${w ? 'truncate' : ''}`}
            style={widthStyle(k)}
          >
            {col.render ? col.render(row) : (row[col.key ?? ''] as ReactNode)}
          </td>
        );
      })}
    </tr>
  );

  return (
    <div className="frappe-card w-full overflow-hidden bg-white shadow-sm border border-gray-200 flex flex-col" style={{ maxHeight: '80vh' }}>
      <div className="px-4 py-3 border-b border-gray-200 flex justify-between items-center bg-gray-50/50">
        <div className="flex gap-3 items-center">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search all columns..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="frappe-input py-1.5 h-8 text-sm w-64 bg-white shadow-sm focus:ring-2 ring-blue-100"
              style={{ paddingLeft: '2rem' }}
            />
          </div>
          <span className="text-xs text-gray-400">|</span>
          <div className="relative inline-block text-left" ref={columnPickerRef}>
            <button
              onClick={() => setIsColumnPickerOpen(!isColumnPickerOpen)}
              className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-gray-600 bg-white hover:bg-gray-50 rounded-md transition-colors border border-gray-200 shadow-sm"
            >
              <Columns size={14} /> Columns <ChevronDown size={14} className="text-gray-400 ml-1" />
            </button>
            {isColumnPickerOpen && (
              <div className="absolute left-0 z-50 mt-1 w-56 bg-white rounded-md shadow-lg border border-gray-200 p-2 transform origin-top transition-all">
                <div className="text-xs font-semibold text-gray-500 px-2 py-1 mb-1 border-b border-gray-100 uppercase tracking-wider">Show Columns</div>
                <div className="max-h-60 overflow-y-auto custom-scrollbar">
                  {columns.map((col, i) => {
                    const key = colKeyOf(col, i);
                    const isVisible = visibleKeys.includes(key);
                    return (
                      <label key={key} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-50 rounded cursor-pointer text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={isVisible}
                          onChange={() => toggleColumn(key)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="truncate">{col.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="text-sm text-gray-500 font-medium">
          {filteredData.length} <span className="text-gray-400 font-normal">records</span>
        </div>
      </div>

      <div className="overflow-x-auto overflow-y-auto flex-1 custom-scrollbar">
        <table className="w-full text-left text-sm text-gray-600 border-collapse">
          <thead className="bg-[#f8f9fa] text-gray-500 text-xs uppercase tracking-wider sticky top-0 z-10 shadow-sm">
            <tr>
              {visibleColumns.map((col, idx) => {
                const k = colKeyOf(col, idx);
                const w = columnWidths[k];
                const sortKey = col.key ?? col.sortKey;
                return (
                  <th
                    key={k}
                    className={`group relative px-4 py-3 font-semibold select-none bg-[#f8f9fa] border-b border-gray-200 ${sortKey && !isResizing ? 'cursor-pointer hover:bg-gray-200/50 transition-colors' : ''} ${col.className ?? ''}`}
                    onClick={() => !isResizing && handleSort(sortKey)}
                    style={widthStyle(k)}
                  >
                    <div className={`flex items-center gap-2 ${w ? 'truncate overflow-hidden' : ''}`}>
                      <span className="truncate">{col.title}</span>
                      {(sortConfig.key === col.key || sortConfig.key === col.sortKey) && (
                        <div className="text-blue-500 shrink-0">
                          {sortConfig.direction === 'asc' ? <ChevronUp size={14} strokeWidth={3} /> : <ChevronDown size={14} strokeWidth={3} />}
                        </div>
                      )}
                    </div>

                    <div
                      onMouseDown={(e) => handleResizeStart(e, k)}
                      className="absolute right-0 top-0 bottom-0 w-[5px] cursor-col-resize hover:bg-blue-400 group-hover:bg-blue-200 z-10 transition-colors"
                      style={{ backgroundColor: activeResizingCol === k ? '#3b82f6' : '' }}
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="px-4 py-16 text-center">
                  <div className="flex flex-col items-center gap-2 text-gray-400">
                    <Search size={32} strokeWidth={1.5} className="text-gray-300" />
                    <span className="text-sm">No records match your criteria.</span>
                  </div>
                </td>
              </tr>
            ) : groupBy && groupedData ? (
              Object.entries(groupedData).map(([groupKey, items]) => {
                const isCollapsed = collapsedGroups.has(groupKey);
                return (
                  <Fragment key={groupKey}>
                    <tr
                      className="bg-[#fdfdfd] hover:bg-gray-50 cursor-pointer border-y border-gray-200 transition-colors"
                      onClick={() => toggleGroup(groupKey)}
                    >
                      <td colSpan={visibleColumns.length} className="px-4 py-2.5">
                        <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                          <button className="p-0.5 rounded-full hover:bg-gray-200 text-gray-500 transition-colors">
                            {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                          </button>
                          <LayoutGrid size={14} className="text-blue-500" />
                          <span>{groupKey}</span>
                          <span className="px-2 py-0.5 ml-2 text-xs font-bold text-gray-500 bg-gray-100 rounded-full border border-gray-200">
                            {items.length}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {!isCollapsed && items.map((row, rowIdx) => renderRow(row, `${groupKey}-${rowIdx}`))}
                  </Fragment>
                );
              })
            ) : (
              currentData.map((row, rowIdx) => renderRow(row, rowIdx))
            )}
          </tbody>
        </table>
      </div>

      {!groupBy && (
        <div className="px-4 py-3 border-t border-gray-200 bg-[#f8f9fa] flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-2">
            <span>{currentData.length > 0 ? (currentPage - 1) * rowsPerPage + 1 : 0} – {Math.min(currentPage * rowsPerPage, sortedData.length)} of <strong>{sortedData.length}</strong> records</span>
            <span className="text-gray-300">|</span>
            <label className="flex items-center gap-1 text-gray-400">
              Rows:
              <select value={pageSize}
                onChange={e => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                className="ml-1 border border-gray-200 rounded text-xs py-0.5 px-1 bg-white text-gray-700 focus:outline-none">
                {[25, 50, 100, 250].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-1">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => prev - 1)}
              className="px-3 py-1.5 rounded-md hover:bg-white hover:shadow-sm border border-transparent hover:border-gray-200 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:border-transparent font-medium transition-all text-gray-700"
            >
              Prev
            </button>
            <span className="px-3 py-1.5 font-semibold text-gray-700 bg-white rounded-md border border-gray-200 shadow-sm">
              {currentPage} / {Math.max(1, totalPages)}
            </span>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(prev => prev + 1)}
              className="px-3 py-1.5 rounded-md hover:bg-white hover:shadow-sm border border-transparent hover:border-gray-200 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:border-transparent font-medium transition-all text-gray-700"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
