import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Smile,
  Frown,
  Smartphone,
  Upload,
  CalendarDays,
  Sparkles,
  ChartNoAxesColumn,
  Check,
  X,
} from "lucide-react";
import {
  forecast,
  grid,
  periodRange,
  periods,
  today,
  shift,
  stats,
  pretty,
  pct,
  mark,
  merge,
  importKit,
  type Days,
  type Period,
  type Mood,
} from "../../../shared/day";
export const Route = createFileRoute("/")({ component: Dashboard, ssr: false });
function Dashboard() {
  const [now, setNow] = useState(today),
    [picked, pick] = useState(""),
    [days, show] = useState<Days>({}),
    [status, setStatus] = useState("Connecting"),
    [pair, setPair] = useState(""),
    [interval, setPeriod] = useState<Period>("Month"),
    [offset, move] = useState(0),
    [weeks, setWeeks] = useState(42);
  const state = useRef<Days>({}),
    pending = useRef<Days>({});
  const selected = picked || now;
  function update(next: Days) {
    state.current = next;
    show(next);
  }
  async function sync(edits: Days = {}) {
    pending.current = merge(pending.current, edits);
    const sent = pending.current;
    if (Object.keys(edits).length) {
      localStorage.setItem("pending", JSON.stringify(sent));
      update(merge(state.current, sent));
      setStatus("Saving");
    }
    try {
      const r = await fetch("/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sent),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) throw Error();
      update(merge(state.current, await r.json()));
      for (const [k, v] of Object.entries(sent))
        if (pending.current[k] === v) delete pending.current[k];
      localStorage.setItem("pending", JSON.stringify(pending.current));
      setStatus(Object.keys(pending.current).length ? "Saving" : "Saved on Mac");
    } catch {
      setStatus("Offline · retrying");
    }
  }
  useEffect(() => {
    pending.current = JSON.parse(localStorage.getItem("pending") || "{}");
    const reload = () => {
      setNow(today());
      void sync();
    };
    const size = () => setWeeks(Math.max(12, Math.min(42, Math.floor((innerWidth - 100) / 21))));
    size();
    reload();
    const timer = setInterval(reload, 12000);
    window.addEventListener("resize", size);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", size);
    };
  }, []);
  const columns = grid(selected < shift(now, -7 * (weeks - 1) + 6) ? selected : now, weeks);
  const [custom, setCustom] = useState<string[] | null>(null);
  const [start, end] = custom || periodRange(now, interval, offset);
  const s = stats(days, start, end),
    f = forecast(days, now);
  const value = days[selected]?.value;
  function record(v: Mood) {
    void sync({ [selected]: mark(state.current, selected, v)[selected] });
  }
  return (
    <main>
      <header>
        <h1>
          <i>
            {Array.from({ length: 9 }, (_, i) => (
              <b key={i} />
            ))}
          </i>
          MyDay
        </h1>
        <span className="status">{status}</span>
        <button
          onClick={() => document.querySelector<HTMLInputElement>("input[type=file]")?.click()}
        >
          <Upload />
          Import HabitKit
        </button>
        <input
          type="file"
          hidden
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file)
              try {
                const result = importKit(await file.text(), days);
                if (!result.size) alert(result.summary);
                else if (confirm(result.summary + "\nImport into MyDay?")) void sync(result.rows);
              } catch {
                alert("Choose a HabitKit JSON export containing Positive Day or Negative Day.");
              }
          }}
        />
        <button
          onClick={async () => {
            try {
              setPair((await (await fetch("/pair")).json()).code);
            } catch {
              alert("Start the local server to pair.");
            }
          }}
        >
          <Smartphone />
          Pair phone
        </button>
      </header>
      {pair && (
        <dialog open>
          <button aria-label="Close" onClick={() => setPair("")}>
            <X />
          </button>
          <h3>Pair your Android phone</h3>Connect to Tailscale and enter this private code in MyDay
          settings.<pre>{pair}</pre>
        </dialog>
      )}
      <section className="hero">
        <div className="row">
          <h2>
            <CalendarDays />
            {selected === now ? "Today" : pretty(selected, { weekday: "long" })}
            <small>{pretty(selected)}</small>
          </h2>
          <div className="nav">
            {picked && <button onClick={() => pick("")}>Today</button>}
            <input
              aria-label="Choose day"
              type="date"
              value={selected}
              max={now}
              onChange={(e) => {
                if (e.target.value <= now) pick(e.target.value);
              }}
            />
          </div>
        </div>
        <div className="map">
          <div className="labels">
            <span>Mon</span>
            <span>Wed</span>
            <span>Fri</span>
            <span>Sun</span>
          </div>
          {columns.map((col, i) => (
            <div className="week" key={col[0]}>
              <span>
                {i < weeks - 2 && +col[0].slice(-2) <= 7 ? pretty(col[0], { month: "short" }) : ""}
              </span>
              {col.map((d) => (
                <button
                  key={d}
                  disabled={d > now}
                  className={
                    (days[d]?.value === 1 ? "green" : days[d]?.value ? "red" : "") +
                    (selected === d ? " selected" : "")
                  }
                  title={
                    pretty(d) +
                    " · " +
                    (days[d]?.value === 1 ? "Positive" : days[d]?.value ? "Negative" : "Unmarked")
                  }
                  onClick={() => pick(d === now ? "" : d)}
                />
              ))}
            </div>
          ))}
        </div>
        <div className="row actions">
          <div>
            <strong>{value ? "Day recorded" : "How was your day?"}</strong>
            {!!value && (
              <button className="clear" onClick={() => record(0)}>
                Clear
              </button>
            )}
          </div>
          {([1, -1] as const).map((v) => (
            <button
              key={v}
              aria-pressed={value === v}
              className={v === 1 ? "positive" : "negative"}
              onClick={() => record(v)}
            >
              {value === v ? <Check /> : v === 1 ? <Smile /> : <Frown />}
              {v === 1 ? "Positive" : "Negative"}
            </button>
          ))}
        </div>
      </section>
      <article>
        <section>
          <h2>
            <Sparkles />
            {f.target === now ? "Today" : "Tomorrow"}’s outlook
          </h2>
          <div className="outlook">
            <div
              className="circle"
              style={{
                background:
                  f.estimate === null
                    ? "#343439"
                    : "conic-gradient(var(--green) " + f.estimate * 100 + "%,var(--red) 0)",
              }}
            >
              <div>
                {f.run}
                <small>day streak</small>
              </div>
            </div>
            <div>
              <p>
                Positive <strong className="pos">{pct(f.estimate)}</strong>
              </p>
              <p>
                Negative{" "}
                <strong className="neg">{pct(f.estimate === null ? null : 1 - f.estimate)}</strong>
              </p>
            </div>
          </div>
          <details>
            <summary>
              {f.count
                ? f.count + " days logged in the past year"
                : "Record a day to see an estimate"}
            </summary>
            Annual positive rate {pct(f.rate)}.{" "}
            {f.run
              ? "After " +
                f.run +
                " " +
                (f.last === 1 ? "positive" : "negative") +
                " in a row, " +
                f.wins +
                " of " +
                f.matches +
                " observed follow-ups were positive. "
              : ""}
            The annual rate counts as 48 observations. Gaps reset streaks.
          </details>
        </section>
        <section>
          <div className="row">
            <h2>
              <ChartNoAxesColumn />
              Day breakdown
            </h2>
            <button
              className="custom"
              onClick={() => setCustom(custom ? null : [start, end > now ? now : end])}
            >
              {custom ? "Reset" : "Custom"}
            </button>
          </div>
          <div className="tabs">
            {periods.map((p) => (
              <button
                key={p}
                aria-pressed={!custom && p === interval}
                onClick={() => {
                  setCustom(null);
                  setPeriod(p);
                  move(0);
                }}
              >
                {p}
              </button>
            ))}
          </div>
          {custom ? (
            <div className="row dates">
              <input
                type="date"
                aria-label="Start"
                max={end}
                value={start}
                onChange={(e) => {
                  const d = e.target.value;
                  if (d && d <= end) setCustom([d, end]);
                }}
              />{" "}
              –{" "}
              <input
                type="date"
                aria-label="End"
                min={start}
                max={now}
                value={end}
                onChange={(e) => {
                  const d = e.target.value;
                  if (d >= start && d <= now) setCustom([start, d]);
                }}
              />
            </div>
          ) : (
            <div className="row range">
              <button aria-label="Previous period" onClick={() => move(offset - 1)}>
                <ChevronLeft />
              </button>
              {pretty(start)} – {pretty(end)}
              <button aria-label="Next period" disabled={!offset} onClick={() => move(offset + 1)}>
                <ChevronRight />
              </button>
            </div>
          )}
          <div className="bar">
            {s.rate !== null && <b style={{ width: s.rate * 100 + "%" }} />}
          </div>
          <div className="row totals">
            <div>
              <strong className="pos">{pct(s.rate)}</strong>
              <small>{s.pos} positive</small>
            </div>
            <div>
              <strong className="neg">{pct(s.rate === null ? null : 1 - s.rate)}</strong>
              <small>{s.neg} negative</small>
            </div>
          </div>
        </section>
      </article>
    </main>
  );
}
