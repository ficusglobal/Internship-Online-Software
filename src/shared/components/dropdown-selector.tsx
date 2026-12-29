import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "../../lib/utils";
import "../../styles/dropdown-fit.css";

interface DropdownOption {
  label: string;
  value: string;
  // A second, smaller line under the label (e.g. the town and university of a college)
  detail?: string;
}

interface DropdownSelectorProps {
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  /** On by default. Opens the list as a fixed layer positioned from the trigger, so a scrolling or clipping parent (a card body with
   *  a sticky footer, a table below) can never hide it. It opens upwards when there is more room above. */
  floating?: boolean;
  onBlur?: () => void;
  onValueChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  value: string;
  /** Server search: called with what is typed (and "" when the list opens); `options` are then the answer as they
   *  come, not filtered here. */
  onSearch?: (query: string) => void;
  // While a server search runs
  searching?: boolean;
  // Shown when there are no options (default "No matching options")
  emptyText?: string;
  // The label of the chosen value when it is not among the options (a server search shows other results)
  selectedLabel?: string;
  // Placeholder of the search box
  searchPlaceholder?: string;
}

/** A shared non-native dropdown, matching the panel's university selector. */
export function DropdownSelector({
  ariaLabel,
  className,
  disabled = false,
  floating = true,
  onBlur,
  onValueChange,
  options,
  placeholder,
  value,
  onSearch,
  searching = false,
  emptyText = "No matching options",
  selectedLabel,
  searchPlaceholder,
}: DropdownSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [placement, setPlacement] = useState<CSSProperties | undefined>();
  const found = options.find((option) => option.value === value);
  const selected = found ?? (value && selectedLabel ? { value, label: selectedLabel } : undefined);
  const filteredOptions = onSearch
    ? options
    : options.filter((option) => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const search = (next: string) => {
    setQuery(next);
    onSearch?.(next);
  };
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(false);
        onBlur?.();
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [onBlur]);
  const place = useCallback(() => {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const gap = 6;
    const below = window.innerHeight - box.bottom - gap - 8;
    const above = box.top - gap - 8;
    const up = below < 240 && above > below;
    const room = Math.max(160, Math.min(352, up ? above : below));
    setPlacement({
      position: "fixed",
      left: box.left,
      width: box.width,
      right: "auto",
      maxHeight: room,
      zIndex: 1000,
      ...(up ? { top: "auto", bottom: window.innerHeight - box.top + gap } : { top: box.bottom + gap, bottom: "auto" }),
    });
  }, []);
  useLayoutEffect(() => {
    if (!floating || !open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [floating, open, place]);
  const choose = (nextValue: string) => {
    onValueChange(nextValue);
    setQuery("");
    onSearch?.("");
    setOpen(false);
    onBlur?.();
  };
  const toggle = () => {
    // Placed before it opens, so the search box is visible (and takes the focus) straight away
    if (floating) place();
    setOpen((current) => {
      if (current) setQuery("");
      if (current) onSearch?.("");
      return !current;
    });
  };
  return (
    <div
      className={cn(
        "dropdown-selector",
        className,
        open && "is-open",
        disabled && "is-disabled",
      )}
      ref={root}
    >
      <button
        type="button"
        className="dropdown-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={selected?.label}
        disabled={disabled}
        ref={trigger}
        onClick={toggle}
      >
        <span className={cn("dropdown-value", !selected && "is-placeholder")}>{selected?.label ?? placeholder ?? "Select an option"}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="dropdown-menu" role="listbox" aria-label={ariaLabel} style={floating ? placement ?? { visibility: "hidden" } : undefined}>
          <input
            className="dropdown-search"
            value={query}
            onChange={(event) => search(event.target.value)}
            placeholder={searchPlaceholder ?? `Search ${ariaLabel?.toLocaleLowerCase() ?? "options"}`}
            autoFocus
          />
          {searching ? (
            <p className="dropdown-empty" role="status">
              Searching…
            </p>
          ) : filteredOptions.length ? (
            filteredOptions.map((option) => (
              <button
                type="button"
                key={option.value}
                role="option"
                aria-selected={option.value === value}
                className={option.value === value ? "selected" : ""}
                onClick={() => choose(option.value)}
              >
                {option.detail ? (
                  <span className="dropdown-option-text">
                    <span>{option.label}</span>
                    <small>{option.detail}</small>
                  </span>
                ) : (
                  <span>{option.label}</span>
                )}
                {option.value === value && <Check size={15} />}
              </button>
            ))
          ) : (
            <p className="dropdown-empty">{emptyText}</p>
          )}
        </div>
      )}
    </div>
  );
}
