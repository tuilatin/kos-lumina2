import { z } from 'zod';

/**
 * Pagination query schema. Both `page` and `pageSize` are optional —
 * when neither is provided the route should return the full list (backward compat).
 *
 * `z.coerce.number()` because query strings are always strings.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(500).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

/**
 * Compute Prisma skip/take from page params, with sensible defaults.
 * Returns `null` when caller didn't request pagination (full list).
 */
export function paginationParams(query: PaginationQuery): { skip: number; take: number; page: number; pageSize: number } | null {
  if (query.page === undefined && query.pageSize === undefined) return null;
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 50;
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize };
}

export function paginated<T>(data: T[], total: number, page: number, pageSize: number): Paginated<T> {
  return {
    data,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}
