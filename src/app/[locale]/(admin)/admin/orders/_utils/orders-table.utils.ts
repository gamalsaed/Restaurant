import type { Pagination } from "@/features/admin-orders/_types/admin-orders.types";

// While the next page loads we still have the old page's numbers. The list is the same one,
// so only the page moves. Otherwise a second click on "next" would ask for the same page again
export const movePagination = (pagination: Pagination, page: number): Pagination => ({
  ...pagination,
  page,
  hasNextPage: page < pagination.totalPages,
  hasPreviousPage: page > 1,
});
