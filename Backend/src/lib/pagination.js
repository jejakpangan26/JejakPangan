import { z } from 'zod';

// Pagination mengikuti konvensi PRD §5.1: ?page=1&limit=20
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export function toOffset({ page, limit }) {
  return { limit, offset: (page - 1) * limit };
}

// Bentuk meta yang sama di setiap endpoint berdaftar, supaya Frontend bisa
// memakai satu komponen pagination untuk semua tabel.
export function buildMeta({ page, limit }, total) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}
