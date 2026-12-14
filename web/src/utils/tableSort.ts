export type SortDirection = 'asc' | 'desc';

export interface TableSortConfig<K extends string = string> {
  key: K | null;
  direction: SortDirection;
}

export function nextSortConfig<K extends string>(
  current: TableSortConfig<K>,
  key: K,
): TableSortConfig<K> {
  if (current.key === key) {
    return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
  }
  return { key, direction: 'asc' };
}

/**
 * Compares two nullable string/number values for table sorting.
 * Null/undefined values are always placed at the bottom regardless of direction.
 */
export function compareSortValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  direction: SortDirection,
): number {
  const aMissing = a === null || a === undefined || a === '';
  const bMissing = b === null || b === undefined || b === '';
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;

  let cmp = 0;
  if (typeof a === 'number' && typeof b === 'number') {
    cmp = a - b;
  } else {
    cmp = String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  }
  return direction === 'asc' ? cmp : -cmp;
}
