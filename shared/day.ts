export type Mood = 1 | -1 | 0;
export type Days = Record<string, { value: Mood; at: number }>;
export const periods = ["Week", "Month", "Quarter", "Year"] as const;
export type Period = (typeof periods)[number];
const pad = (v: number) => String(v).padStart(2, "0");
export function today(d = new Date()) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
export function shift(day: string, n: number) {
  return new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
}
export function pretty(
  day: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" },
) {
  return new Date(day + "T12:00:00").toLocaleDateString("en-US", options);
}
export function periodRange(day: string, p: Period, n: number) {
  const d = new Date(day);
  if (p === "Week") {
    const start = shift(day, 7 * n - ((d.getUTCDay() + 6) % 7));
    return [start, shift(start, 6)];
  }
  const months = { Month: 1, Quarter: 3, Year: 12 }[p];
  const first = (k: number) =>
    new Date(
      Date.UTC(d.getUTCFullYear(), (Math.floor(d.getUTCMonth() / months) + n + k) * months, 1),
    )
      .toISOString()
      .slice(0, 10);
  return [first(0), shift(first(1), -1)];
}
export function stats(days: Days, start: string, end: string) {
  let pos = 0,
    neg = 0;
  for (const [date, row] of Object.entries(days))
    if (date >= start && date <= end) {
      if (row.value === 1) pos++;
      if (row.value === -1) neg++;
    }
  return { pos, neg, count: pos + neg, rate: pos + neg ? pos / (pos + neg) : null };
}
export const pct = (v: number | null) => (v === null ? "—" : (v * 100).toFixed(2) + "%");
export function forecast(days: Days, now = today()) {
  const target = days[now]?.value ? shift(now, 1) : now;
  const from = shift(target, -365);
  const { rate, count } = stats(days, from, shift(target, -1));
  let last: Mood = 0,
    run = 0;
  const samples = new Map<number, number[]>();
  for (let date = from; date < target; date = shift(date, 1)) {
    const value = days[date]?.value || 0;
    if (value && run) {
      const key = last * run;
      const sample = samples.get(key) || [0, 0];
      sample[0] += Number(value === 1);
      sample[1]++;
      samples.set(key, sample);
    }
    run = value ? (last === value ? run + 1 : 1) : 0;
    last = value;
  }
  const [wins, matches] = samples.get(last * run) || [0, 0];
  return {
    target,
    count,
    rate,
    last,
    run,
    wins,
    matches,
    estimate: rate === null ? null : (wins + 48 * rate) / (matches + 48),
  };
}
export function merge(a: Days, b: Days) {
  const next = { ...a };
  for (const [d, r] of Object.entries(b)) {
    const old = next[d];
    if (!old || old.at < r.at || (old.at === r.at && old.value < r.value)) next[d] = r;
  }
  return next;
}
export function mark(days: Days, date: string, value: Mood): Days {
  const previous = days[date];
  // Keep a timestamped clear so undo also wins against an older offline copy.
  const next = previous?.value === value ? 0 : value;
  return { ...days, [date]: { value: next, at: Math.max(Date.now(), (previous?.at || 0) + 1) } };
}
export function importKit(raw: string, days: Days, now = today()) {
  const { habits, completions } = JSON.parse(raw.replace(/^\uFEFF/, ""));
  if (!Array.isArray(habits) || !Array.isArray(completions))
    throw Error("Choose a HabitKit JSON export.");
  const ids = new Map();
  for (const h of habits) {
    const name = h.name.trim().toLowerCase();
    if (name === "positive day" || name === "negative day")
      ids.set(h.id, name === "positive day" ? 1 : -1);
  }
  if (!ids.size) throw Error("No Positive Day or Negative Day habits found.");
  const rows: Days = {};
  let skipped = 0;
  const conflicts = new Set<string>();
  for (const c of completions) {
    const value = ids.get(c.habitId);
    if (!value || c.amountOfCompletions <= 0) continue;
    const time = Date.parse(c.date);
    if (!Number.isFinite(time)) {
      skipped++;
      continue;
    }
    const date =
      /Z$|[+-]\d\d:\d\d$/.test(c.date) && Number.isFinite(c.timezoneOffsetInMinutes)
        ? new Date(time + c.timezoneOffsetInMinutes * 60000).toISOString().slice(0, 10)
        : c.date.slice(0, 10);
    if (date > now || days[date]) {
      skipped++;
      continue;
    }
    if (rows[date] && rows[date].value !== value) conflicts.add(date);
    // Imports lose to manual edits, including deletions on offline devices.
    rows[date] = { value, at: 1 };
  }
  for (const date of conflicts) delete rows[date];
  const size = Object.keys(rows).length;
  return {
    rows,
    size,
    summary:
      size + " new days · " + skipped + " skipped · " + conflicts.size + " conflicting dates",
  };
}
export function grid(end: string, weeks: number) {
  const last = shift(end, (7 - new Date(end).getUTCDay()) % 7);
  return Array.from({ length: weeks }, (_, i) =>
    Array.from({ length: 7 }, (_, j) => shift(last, (i - weeks) * 7 + 1 + j)),
  );
}

export function formatDateInput(text: string) {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)].filter(Boolean).join("-");
}
export function validDate(day: string) {
  return (
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    shift(day, 0) === day
  );
}
export function rangeError(start: string, end: string, now: string) {
  if (!validDate(start) || !validDate(end)) return "Enter both dates as YYYY-MM-DD.";
  if (start > now || end > now) return "Choose dates no later than today.";
  if (start > end) return "The end date must be on or after the start.";
  return "";
}
export function monthCells(month: string) {
  const [first, last] = periodRange(month, "Month", 0);
  const [monday] = periodRange(first, "Week", 0);
  const rows = Math.ceil(((Date.parse(last) - Date.parse(monday)) / 86400000 + 1) / 7);
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: 7 }, (_, c) => {
      const day = shift(monday, r * 7 + c);
      return day < first || day > last ? "" : day;
    }),
  );
}
