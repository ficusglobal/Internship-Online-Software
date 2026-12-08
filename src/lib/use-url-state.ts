import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

// The one pattern for list state that must survive a reload, the back button and a shared link:
// filters, search text, page and page size live in the URL query string (?q=ravi&status=ENROLLED&page=2&size=50).
// A value equal to its default is left out, so the plain URL is the unfiltered list.
//
//   const [filters, setFilters] = useUrlState({ status: "", college: "" });
//   setFilters({ status: "ENROLLED" });          // changes the URL; other keys are kept
//
// `prefix` keeps two tables on one page apart ("batches" -> ?batches.q=…&batches.page=…).
export function useUrlState<T extends Record<string, string>>(defaults: T, prefix = ""): [T, (patch: Partial<T>) => void] {
  const [params, setParams] = useSearchParams();
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const keyOf = useCallback((key: string) => (prefix ? `${prefix}.${key}` : key), [prefix]);

  // Re-read only when this state's own parameters change, so unrelated URL changes do not re-render consumers
  const signature = Object.keys(defaults)
    .map((key) => params.get(keyOf(key)) ?? "")
    .join("\u0001");
  const values = useMemo(() => {
    const next: Record<string, string> = {};
    Object.entries(defaultsRef.current).forEach(([key, fallback]) => {
      next[key] = params.get(keyOf(key)) ?? fallback;
    });
    return next as T;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, keyOf]);

  const set = useCallback(
    (patch: Partial<T>) => {
      setParams(
        () => {
          // The address itself, not the router's copy from the last render: two updates in a row (a filter and
          // "back to page 1"), or one from a timer, would otherwise undo each other
          const next = new URLSearchParams(window.location.search);
          Object.entries(patch).forEach(([key, value]) => {
            const fallback = defaultsRef.current[key] ?? "";
            if (value === undefined || value === fallback || value === "") next.delete(keyOf(key));
            else next.set(keyOf(key), String(value));
          });
          return next;
        },
        { replace: true },
      );
    },
    [setParams, keyOf],
  );

  return [values, set];
}

// Page number (0-based in code, 1-based in the URL) and page size
export const PAGE_PARAM_DEFAULTS = { page: "", size: "" };

// Search box whose text is kept in the URL: typing is instant, the URL (and anything that reloads from it,
// such as a server search) updates after `delay` ms of silence.
export function useUrlSearch(prefix = "", delay = 300): { input: string; query: string; setInput: (value: string) => void } {
  const [url, setUrl] = useUrlState({ q: "" }, prefix);
  const [input, setInputState] = useState(url.q);
  const timer = useRef<number | undefined>(undefined);

  // The URL changed from outside (back button, a link): show it in the box
  useEffect(() => {
    setInputState(url.q);
  }, [url.q]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setInput = useCallback(
    (value: string) => {
      setInputState(value);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setUrl({ q: value.trim() }), value ? delay : 0);
    },
    [setUrl, delay],
  );

  return { input, query: url.q, setInput };
}

// Page + size in the URL. `page` is 0-based for callers; the URL shows it 1-based (?page=3 is the third page).
export function useUrlPaging(prefix = "", defaultSize = 10): { page: number; pageSize: number; setPage: (page: number) => void; setPageSize: (size: number) => void } {
  const [url, setUrl] = useUrlState(PAGE_PARAM_DEFAULTS, prefix);
  const page = Math.max(0, (Number(url.page) || 1) - 1);
  const size = Number(url.size);
  const pageSize = [10, 50, 100, 200, 500].includes(size) ? size : defaultSize;
  return {
    page,
    pageSize,
    setPage: (next) => setUrl({ page: next > 0 ? String(next + 1) : "" }),
    setPageSize: (next) => setUrl({ size: next === defaultSize ? "" : String(next), page: "" }),
  };
}
