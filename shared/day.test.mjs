import test from "node:test";
import assert from "node:assert/strict";
import { importKit, forecast, shift, periodRange, merge, mark, stats, pct, grid } from "./day.ts";
const date = "2026-01-01";
test("rates use only recorded days", () => {
  const rows = Object.fromEntries(
    Array.from({ length: 365 }, (_, i) => [
      shift(date, -i - 1),
      { value: i < 275 ? 1 : -1, at: 1 },
    ]),
  );
  assert.equal(pct(stats(rows, "2024-01-01", date).rate), "75.34%");
  assert.equal(forecast(rows, date).count, 365);
  assert.equal(forecast({}, date).estimate, null);
  assert.equal(forecast(rows, date).estimate, 275 / 365);
});
test("exact streak transitions and gaps", () => {
  let rows = {};
  for (const [i, v] of [-1, -1, 1, -1, -1, 1, -1, -1].entries())
    rows = mark(rows, shift(date, i - 7), v);
  const f = forecast(rows, date);
  assert.equal(f.target, shift(date, 1));
  assert.equal(f.matches, 2);
  assert.equal(f.estimate, 14 / 50);
  assert.equal(forecast(rows, shift(date, 2)).run, 0);
  assert.equal(forecast(rows, shift(date, 2)).estimate, 0.25);
});
test("calendar boundaries", () => {
  const week = (start) => Array.from({ length: 7 }, (_, i) => shift(start, i));
  assert.deepEqual(periodRange(date, "Week", 0), ["2025-12-28", "2026-01-03"]);
  assert.deepEqual(periodRange("2026-01-04", "Week", 0), ["2026-01-04", "2026-01-10"]);
  assert.deepEqual(periodRange(date, "Quarter", -1), ["2025-10-01", "2025-12-31"]);
  assert.deepEqual(periodRange("2024-03-31", "Month", -1), ["2024-02-01", "2024-02-29"]);
  assert.equal(grid(date, 20).flat().length, 140);
  for (const end of ["2026-01-03", "2026-01-04"])
    assert.deepEqual(grid(end, 2)[1], end === "2026-01-03" ? week("2025-12-28") : week(end));
});
test("offsets, zero counts, repeats, collisions and protected edits", () => {
  const entry = {
    date: "2026-01-02T01:15:00.000Z",
    habitId: "p",
    amountOfCompletions: 1,
    timezoneOffsetInMinutes: -360,
  };
  const raw = JSON.stringify({
    habits: [
      { id: "p", name: "Positive Day" },
      { id: "n", name: "Negative Day" },
    ],
    completions: [
      entry,
      entry,
      { ...entry, amountOfCompletions: 0, habitId: "n" },
      { ...entry, date: "2025-05-01" },
      { ...entry, date: "2025-05-01", habitId: "n" },
    ],
  });
  const first = importKit(raw, {}, date);
  assert.deepEqual(first.rows, { [date]: { value: 1, at: 1 } });
  assert.equal(importKit(raw, first.rows, date).size, 0);
  assert.equal(importKit(raw, mark({}, date, 0), date).size, 0);
});
test("offline updates merge per date and preserve clears", () => {
  const a = mark({}, date, 1),
    b = mark(a, date, 0),
    other = mark({}, shift(date, 1), -1);
  assert.deepEqual(merge(merge(a, other), b), { ...b, ...other });
  assert.deepEqual(merge(a, b), merge(b, a));
});
test("tapping either rating again clears only that day and switching replaces it", () => {
  for (const value of [-1, 1]) {
    const yesterday = shift(date, -1);
    const original = mark({}, yesterday, 1);
    const checked = mark(original, date, value);
    const undone = mark(checked, date, value);
    assert.equal(undone[date].value, 0);
    assert.ok(undone[date].at > checked[date].at);
    assert.deepEqual(merge(undone, checked), undone);
    assert.deepEqual(undone[yesterday], original[yesterday]);
    assert.equal(stats(undone, date, date).count, 0);
    assert.equal(mark(undone, date, value)[date].value, value);
    assert.equal(mark(checked, date, -value)[date].value, -value);
  }
});
test("typed dates, inclusive ranges and calendar boundaries", async () => {
  const { formatDateInput, monthCells, rangeError } = await import("./day.ts");
  assert.equal(formatDateInput("20240229"), "2024-02-29");
  assert.equal(formatDateInput("2024-02-2"), "2024-02-2");
  assert.equal(rangeError("2024-02-29", "2024-02-29", date), "");
  assert.ok(rangeError("2025-02-29", date, date));
  assert.ok(rangeError(date, "2026-01-02", date));
  assert.ok(rangeError(date, "2025-12-31", date));
  assert.equal(monthCells("2024-02-01").flat().filter(Boolean).length, 29);
  assert.equal(monthCells("2026-03-01")[0][0], "2026-03-01");
  assert.equal(monthCells("2026-03-01")[4][2], "2026-03-31");
  assert.equal(monthCells("2026-02-01").length, 4);
});
