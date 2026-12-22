import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { monthCells, periodRange, pretty, shift } from "../../shared/day";

const monthOf = (day: string) => day.slice(0, 7) + "-01";
type Props = {
  label: string;
  value: string;
  now: string;
  min?: string;
  max?: string;
  showDate?: boolean;
  onChange: (day: string) => void;
};
export default function DatePicker({
  label,
  value,
  now,
  min = "1000-01-01",
  max = now,
  showDate,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);
  // The day arrow keys move from; its month is the one on screen.
  const [cursor, setCursor] = useState(value);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    moveFocus = useRef(false);
  const month = monthOf(cursor);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    root.current?.querySelector<HTMLElement>('.days [tabindex="0"]')?.focus();
  }, [open, cursor]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function choose(day: string) {
    onChange(day);
    close();
  }
  function go(day: string) {
    const next = day > max ? max : day < min ? min : day;
    if (next === cursor) return;
    moveFocus.current = true;
    setCursor(next);
  }
  function goMonth(n: number) {
    const [start, end] = periodRange(month, "Month", n);
    const day = start.slice(0, 8) + cursor.slice(-2);
    go(day > end ? end : day);
  }
  function onDayKey(e: KeyboardEvent) {
    const weekday = new Date(cursor).getUTCDay();
    const moves: Record<string, () => void> = {
      ArrowLeft: () => go(shift(cursor, -1)),
      ArrowRight: () => go(shift(cursor, 1)),
      ArrowUp: () => go(shift(cursor, -7)),
      ArrowDown: () => go(shift(cursor, 7)),
      Home: () => go(shift(cursor, -weekday)),
      End: () => go(shift(cursor, 6 - weekday)),
      PageUp: () => goMonth(e.shiftKey ? -12 : -1),
      PageDown: () => goMonth(e.shiftKey ? 12 : 1),
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    moves[e.key]();
  }
  function arrow(n: number, Icon: typeof ChevronLeft, label: string) {
    const [dest, last] = periodRange(month, "Month", n);
    return (
      <button
        type="button"
        aria-label={label}
        disabled={dest > max || last < min}
        onClick={() => setCursor(dest < min ? min : dest)}
      >
        <Icon />
      </button>
    );
  }
  return (
    <div
      className="picker"
      ref={root}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") close();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="trigger"
        aria-label={showDate ? label + ", " + pretty(value) : label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (open) return setOpen(false);
          moveFocus.current = true;
          setCursor(value);
          setOpen(true);
        }}
      >
        {showDate && pretty(value)}
        <CalendarDays />
      </button>
      {open && (
        <div className="calendar" role="dialog" aria-label={label}>
          <div className="month">
            {arrow(-12, ChevronsLeft, "Previous year")}
            {arrow(-1, ChevronLeft, "Previous month")}
            <strong aria-live="polite">{pretty(month, { month: "long", year: "numeric" })}</strong>
            {arrow(1, ChevronRight, "Next month")}
            {arrow(12, ChevronsRight, "Next year")}
          </div>
          <div className="days" onKeyDown={onDayKey}>
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {monthCells(month)
              .flat()
              .map((day, i) =>
                day ? (
                  <button
                    type="button"
                    key={day}
                    aria-label={pretty(day, { dateStyle: "full" })}
                    aria-pressed={day === value}
                    aria-current={day === now ? "date" : undefined}
                    tabIndex={day === cursor ? 0 : -1}
                    disabled={day > max || day < min}
                    onClick={() => choose(day)}
                  >
                    {Number(day.slice(-2))}
                  </button>
                ) : (
                  <i key={i} />
                ),
              )}
          </div>
          {now >= min && now <= max && (
            <button type="button" className="custom" onClick={() => choose(now)}>
              Today
            </button>
          )}
        </div>
      )}
    </div>
  );
}
