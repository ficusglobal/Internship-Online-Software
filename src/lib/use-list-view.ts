import { useEffect, useMemo, useRef } from "react";
import type { PaginationProps } from "../shared/components/pagination";
import { useUrlPaging, useUrlSearch } from "./use-url-state";

export const DEFAULT_PAGE_SIZE = 10;

export interface ListView<T> {
  // The rows of the current page; null while the list is still loading
  rows: T[] | null;
  // The text in the search box (instant); the list filters on it after a short pause
  query: string;
  setQuery: (query: string) => void;
  // Number of items after searching (before paging)
  matches: number;
  // Number of items before searching
  total: number;
  // Spread into <Pagination />
  pagination: Pick<PaginationProps, "page" | "pageSize" | "total" | "onPageChange" | "onPageSizeChange">;
}

// Search + paging for a list that is already in memory. The search text, page and page size are kept in the
// URL (see lib/use-url-state.ts), so a reload, the back button or a shared link shows the same view.
// `searchText` returns the text a row can be found by. The view goes back to page 1 when the search text or
// `resetKey` (e.g. the active filters) changes, and steps back when the last page empties (after a delete).
// `urlPrefix` separates two tables on one page.
export function useListView<T>(items: T[] | null, searchText: (item: T) => string, resetKey: unknown = "", urlPrefix = ""): ListView<T> {
  const search = useUrlSearch(urlPrefix);
  const { page, pageSize, setPage, setPageSize } = useUrlPaging(urlPrefix, DEFAULT_PAGE_SIZE);
  const searchRef = useRef(searchText);
  searchRef.current = searchText;

  const needle = search.query.trim().toLocaleLowerCase();
  const filtered = useMemo(
    () => (items === null ? null : needle ? items.filter((item) => searchRef.current(item).toLocaleLowerCase().includes(needle)) : items),
    [items, needle],
  );

  // A changed search or filter starts at page 1 (but not on the first render, which must keep ?page= from the link)
  const first = useRef(true);
  const signature = `${needle}\u0001${String(resetKey)}`;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const matches = filtered?.length ?? 0;
  const lastPage = Math.max(0, Math.ceil(matches / pageSize) - 1);
  const safePage = Math.min(page, lastPage);
  const rows = useMemo(() => (filtered === null ? null : filtered.slice(safePage * pageSize, (safePage + 1) * pageSize)), [filtered, safePage, pageSize]);

  return {
    rows,
    query: search.input,
    setQuery: search.setInput,
    matches,
    total: items?.length ?? 0,
    pagination: { page: safePage, pageSize, total: matches, onPageChange: setPage, onPageSizeChange: setPageSize },
  };
}
