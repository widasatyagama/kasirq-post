type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

/**
 * Supabase REST commonly caps a response at 1,000 rows. Fetch every page so
 * history, finance, debts and backup-driven reports do not silently truncate.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
