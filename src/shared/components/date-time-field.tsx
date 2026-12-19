import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { addDays, addMonths, isoOf, MONTHS, monthGrid, partsOf, readDate, readTime, timeOf, WEEKDAYS } from "../../lib/calendar";
import { cn } from "../../lib/utils";
import "../../styles/date-time-field.css";

type FieldType = "date" | "time" | "datetime-local";

interface DateTimeFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "min" | "max"> {
  type?: FieldType;
  // Same formats as the browser's boxes: 2026-12-19, 15:04, 2026-12-19T15:04. "" = empty
  value: string;
  /** `incomplete`: the box is only partly typed, so "" does not mean that it was cleared. */
  onValueChange: (value: string, incomplete: boolean) => void;
  min?: string;
  max?: string;
  // datetime-local: the time a day gets when it is picked and no time is set yet
  defaultTime?: string;
  // false hides "Clear" for a date that is always needed
  clearable?: boolean;
}

const NAMES: Record<FieldType, string> = { date: "calendar", time: "clock", "datetime-local": "calendar" };
const PHONE = "(max-width: 600px)";

const todayIso = () => {
  const now = new Date();
  return isoOf(now.getFullYear(), now.getMonth(), now.getDate());
};

/** The one date / time field of the portal. The date can be typed as before; the browser's own picker is replaced by the
 *  portal's calendar and clock (a bottom sheet on phones). The panel is a layer on the page body, so no card or modal cuts it off. */
export function DateTimeField({ type = "date", value, onValueChange, min, max, defaultTime = "00:00", clearable = true, disabled, className, onBlur, ...input }: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<CSSProperties>({ opacity: 0 });
  const root = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Opened from the button or the keyboard: the focus moves into the panel. Opened by a click in the box: typing goes on
  const [takeFocus, setTakeFocus] = useState(false);

  const show = (focus: boolean) => {
    if (disabled) return;
    setTakeFocus(focus);
    setOpen(true);
  };
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);

  const place = useCallback(() => {
    const anchor = root.current?.getBoundingClientRect();
    const layer = panel.current;
    if (!anchor || !layer) return;
    if (window.matchMedia(PHONE).matches) {
      setPlacement({});
      return;
    }
    const gap = 6;
    const edge = 8;
    const { offsetWidth: width, offsetHeight: height } = layer;
    const below = window.innerHeight - anchor.bottom - gap - edge;
    const up = below < height && anchor.top - gap - edge > below;
    const top = up ? anchor.top - gap - height : anchor.bottom + gap;
    setPlacement({
      left: Math.max(edge, Math.min(anchor.left, window.innerWidth - width - edge)),
      top: Math.max(edge, Math.min(top, window.innerHeight - height - edge)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const observer = new ResizeObserver(place);
    if (panel.current) observer.observe(panel.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [open, place]);

  const pick = (next: string) => {
    // A half-typed box reads as "" already, so the browser must be told to empty it
    if (!next && box.current) box.current.value = "";
    onValueChange(next, false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open) {
      // Closes only the panel, not the form behind it
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.target === box.current && (event.key === " " || event.key === "F4" || (event.altKey && event.key === "ArrowDown"))) {
      // The keys that open the browser's own picker
      event.preventDefault();
      show(true);
    }
  };

  const Icon = type === "time" ? Clock : CalendarDays;
  return (
    <span
      ref={root}
      className={cn("dt-field", open && "is-open", className)}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !root.current?.contains(next) && !panel.current?.contains(next)) setOpen(false);
      }}
    >
      <input
        {...input}
        ref={box}
        className="input"
        type={type}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onBlur={onBlur}
        onPointerDown={() => show(false)}
        onClick={(event) => event.preventDefault()}
        onChange={(event) => onValueChange(event.target.value, event.target.validity.badInput)}
      />
      <button ref={trigger} type="button" className="dt-trigger" disabled={disabled} aria-label={`Open the ${NAMES[type]}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close(false) : show(true))}>
        <Icon size={17} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          // Events stay in this layer: a popover or modal around the field must not take them for outside clicks or its own keys
          <div className="dt-layer" onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
            <div className="dt-backdrop" onClick={() => close(false)} />
            <Panel layer={panel} style={placement} type={type} value={value} min={min} max={max} defaultTime={defaultTime} clearable={clearable} takeFocus={takeFocus} onPick={pick} onClose={() => close(true)} />
          </div>,
          document.body,
        )}
    </span>
  );
}

interface PanelProps {
  layer: RefObject<HTMLDivElement>;
  style: CSSProperties;
  type: FieldType;
  value: string;
  min?: string;
  max?: string;
  defaultTime: string;
  clearable: boolean;
  takeFocus: boolean;
  onPick: (value: string) => void;
  onClose: () => void;
}

function Panel({ layer, style, type, value, min, max, defaultTime, clearable, takeFocus, onPick, onClose }: PanelProps) {
  const date = type === "time" ? "" : readDate(value);
  const time = type === "date" ? "" : readTime(type === "time" ? value : value.slice(11));
  const today = todayIso();
  const todayAllowed = (!min || today >= min.slice(0, 10)) && (!max || today <= max.slice(0, 10));

  const chooseDay = (day: string) => {
    if (type === "date") {
      onPick(day);
      onClose();
    } else onPick(`${day}T${time || defaultTime}`);
  };
  // A time picked before a day belongs to today, or to the nearest day that is allowed
  const nearest = min && today < min.slice(0, 10) ? min.slice(0, 10) : max && today > max.slice(0, 10) ? max.slice(0, 10) : today;
  const chooseTime = (next: string) => onPick(type === "time" ? next : `${date || nearest}T${next}`);

  const trapTab = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    event.stopPropagation();
    const items = Array.from(layer.current?.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])') ?? []);
    const index = items.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    items[(index + (event.shiftKey ? -1 : 1) + items.length) % items.length]?.focus();
  };

  return (
    <div ref={layer} className={cn("dt-panel", `is-${type}`)} style={style} role="dialog" aria-label={type === "time" ? "Choose a time" : type === "date" ? "Choose a date" : "Choose a date and time"} tabIndex={-1} onKeyDown={trapTab}>
      <div className="dt-body">
        {type !== "time" && <Calendar value={date} today={today} min={min?.slice(0, 10)} max={max?.slice(0, 10)} takeFocus={takeFocus} onPick={chooseDay} />}
        {type !== "date" && <TimeColumns value={time} takeFocus={takeFocus && type === "time"} onPick={chooseTime} />}
      </div>
      <div className="dt-foot">
        {clearable && (
          <button
            type="button"
            className="dt-link is-quiet"
            disabled={!value}
            onClick={() => {
              onPick("");
              onClose();
            }}
          >
            Clear
          </button>
        )}
        {type !== "time" && (
          <button type="button" className="dt-link" disabled={!todayAllowed} onClick={() => chooseDay(today)}>
            Today
          </button>
        )}
        {type !== "date" && (
          <button type="button" className="dt-done" onClick={onClose}>
            <Check size={15} aria-hidden="true" /> Done
          </button>
        )}
      </div>
    </div>
  );
}

interface CalendarProps {
  value: string;
  today: string;
  min?: string;
  max?: string;
  takeFocus: boolean;
  onPick: (day: string) => void;
}

function Calendar({ value, today, min, max, takeFocus, onPick }: CalendarProps) {
  const within = useCallback((day: string) => (min && day < min ? min : max && day > max ? max : day), [min, max]);
  // The day the arrow keys stand on; its month is the one shown
  const [cursor, setCursor] = useState(() => value || within(today));
  const [view, setView] = useState<"days" | "months">("days");
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(takeFocus);

  // Follows a date that is typed while the calendar is open
  useEffect(() => {
    if (value) setCursor(value);
  }, [value]);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [cursor, view]);

  const { year, month } = partsOf(cursor);
  const blocked = (day: string) => Boolean((min && day < min) || (max && day > max));
  const monthBlocked = (y: number, m: number) => Boolean((min && isoOf(y, m, 31) < min) || (max && isoOf(y, m, 1) > max));
  const step = view === "days" ? 1 : 12;
  const turn = (by: number) => setCursor((current) => addMonths(current, by));
  // No earlier month (or year) has a day that can be chosen
  const prevBlocked = Boolean(min && (view === "days" ? isoOf(year, month, 1) : isoOf(year, 0, 1)) <= min);
  const nextBlocked = Boolean(max && (view === "days" ? isoOf(year, month, 31) : isoOf(year, 11, 31)) >= max);

  const onKeyDown = (event: KeyboardEvent) => {
    const weekday = new Date(`${cursor}T00:00:00Z`).getUTCDay();
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -weekday),
      End: () => addDays(cursor, 6 - weekday),
      PageUp: () => addMonths(cursor, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(cursor, event.shiftKey ? 12 : 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const next = within(move());
    if (next === cursor) return;
    moveFocus.current = true;
    setCursor(next);
  };

  // The arrows can lead to a month where this day cannot be chosen: the keyboard then enters at the nearest one
  const entry = within(cursor);
  return (
    <div className="dt-calendar">
      <div className="dt-head">
        <button type="button" className="dt-arrow" disabled={prevBlocked} aria-label={view === "days" ? "Previous month" : "Previous year"} onClick={() => turn(-step)}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <button type="button" className="dt-title" aria-expanded={view === "months"} aria-label={`${MONTHS[month]} ${year}, choose a month`} onClick={() => setView(view === "days" ? "months" : "days")}>
          {view === "days" ? `${MONTHS[month]} ${year}` : year}
        </button>
        <button type="button" className="dt-arrow" disabled={nextBlocked} aria-label={view === "days" ? "Next month" : "Next year"} onClick={() => turn(step)}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <span className="dt-sr" aria-live="polite">
          {MONTHS[month]} {year}
        </span>
      </div>
      {view === "months" ? (
        <div className="dt-months">
          {MONTHS.map((name, index) => (
            <button
              key={name}
              type="button"
              aria-label={`${name} ${year}`}
              aria-pressed={index === month}
              className={cn(index === month && "is-chosen", today.slice(0, 7) === isoOf(year, index, 1).slice(0, 7) && "is-today")}
              disabled={monthBlocked(year, index)}
              onClick={() => {
                moveFocus.current = true;
                setCursor(addMonths(cursor, index - month));
                setView("days");
              }}
            >
              {name.slice(0, 3)}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="dt-week" aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="dt-days" ref={grid} onKeyDown={onKeyDown}>
            {monthGrid(year, month).map((day) => {
              const parts = partsOf(day);
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  tabIndex={day === entry ? 0 : -1}
                  aria-label={`${parts.day} ${MONTHS[parts.month]} ${parts.year}`}
                  aria-pressed={day === value}
                  aria-current={day === today ? "date" : undefined}
                  disabled={blocked(day)}
                  className={cn(day === value && "is-chosen", day === today && "is-today", parts.month !== month && "is-outside")}
                  onClick={() => onPick(day)}
                >
                  {parts.day}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute);
const two = (value: number) => String(value).padStart(2, "0");

function TimeColumns({ value, takeFocus, onPick }: { value: string; takeFocus: boolean; onPick: (time: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const hour24 = value ? Number(value.slice(0, 2)) : null;
  const minute = value ? Number(value.slice(3)) : null;
  const hour = hour24 === null ? null : hour24 % 12 || 12;
  const pm = hour24 !== null && hour24 >= 12;

  // The chosen hour and minute stand in view when the clock opens, and after typing
  useLayoutEffect(() => {
    root.current?.querySelectorAll<HTMLElement>(".dt-column").forEach((column) => {
      const chosen = column.querySelector<HTMLElement>(".is-chosen");
      if (!chosen) return;
      const top = chosen.offsetTop - column.offsetTop;
      if (top < column.scrollTop || top + chosen.offsetHeight > column.scrollTop + column.clientHeight) column.scrollTop = top - (column.clientHeight - chosen.offsetHeight) / 2;
    });
  }, [value]);
  useEffect(() => {
    if (takeFocus) (root.current?.querySelector<HTMLElement>(".is-chosen") ?? root.current?.querySelector<HTMLElement>("button"))?.focus();
    // Only when it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Up and down move within a column
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const target = event.target as HTMLElement;
    const next = event.key === "ArrowDown" ? target.nextElementSibling : target.previousElementSibling;
    if (next instanceof HTMLButtonElement && !next.disabled) next.focus();
  };
  // Without a time yet, an hour means the usual class time: 7 to 11 in the morning, 12 to 6 in the afternoon
  const chooseHour = (next: number) => onPick(timeOf(next, minute ?? 0, hour24 === null ? next === 12 || next < 7 : pm));
  const option = (label: string, chosen: boolean, name: string, onClick: () => void, disabled = false, first = false) => (
    <button key={label} type="button" className={chosen ? "is-chosen" : ""} aria-pressed={chosen} aria-label={name} disabled={disabled} tabIndex={chosen || first ? 0 : -1} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className="dt-time" ref={root} onKeyDown={onKeyDown}>
      <div className="dt-time-now" aria-live="polite">
        {hour === null ? "--:--" : `${two(hour)}:${two(minute ?? 0)}`} <small>{hour === null ? "" : pm ? "PM" : "AM"}</small>
      </div>
      <div className="dt-columns">
        <div className="dt-column" role="group" aria-label="Hour">
          {HOURS.map((item, index) => option(two(item), item === hour, `${item} o'clock`, () => chooseHour(item), false, hour === null && index === 0))}
        </div>
        <div className="dt-column" role="group" aria-label="Minute">
          {MINUTES.map((item) => option(two(item), item === minute, `${item} minutes`, () => onPick(timeOf(hour ?? 12, item, pm)), hour === null))}
        </div>
        <div className="dt-column is-period" role="group" aria-label="AM or PM">
          {option("AM", hour !== null && !pm, "AM", () => onPick(timeOf(hour ?? 12, minute ?? 0, false)), hour === null)}
          {option("PM", pm, "PM", () => onPick(timeOf(hour ?? 12, minute ?? 0, true)), hour === null)}
        </div>
      </div>
    </div>
  );
}
