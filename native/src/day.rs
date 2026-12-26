use chrono::{DateTime, Datelike, Duration, Months, NaiveDate as Date, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct Mark {
    pub value: i8,
    pub at: i64,
}
pub type Days = BTreeMap<Date, Mark>;
pub fn mood(days: &Days, d: Date) -> i8 {
    days.get(&d).map_or(0, |m| m.value)
}
pub fn mark(days: &Days, d: Date, v: i8) -> Mark {
    Mark {
        value: if mood(days, d) == v { 0 } else { v },
        at: Utc::now()
            .timestamp_millis()
            .max(days.get(&d).map_or(1, |m| m.at + 1)),
    }
}
pub fn merge(days: &mut Days, incoming: Days) {
    for (d, m) in incoming {
        if days
            .get(&d)
            .is_none_or(|old| (old.at, old.value) < (m.at, m.value))
        {
            days.insert(d, m);
        }
    }
}
pub fn shift(d: Date, n: i64) -> Date {
    d + Duration::days(n)
}
pub fn sunday(d: Date) -> Date {
    shift(d, -(d.weekday().num_days_from_sunday() as i64))
}
pub fn range(d: Date, p: usize, n: i32) -> (Date, Date) {
    if p == 0 {
        let a = shift(sunday(d), 7 * n as i64);
        return (a, shift(a, 6));
    }
    let span = [0, 1, 3, 12][p];
    let base = Date::from_ymd_opt(d.year(), d.month0() / span * span + 1, 1).unwrap();
    let months = Months::new(span * n.unsigned_abs());
    let a = if n < 0 { base - months } else { base + months };
    (a, shift(a + Months::new(span), -1))
}
#[derive(Default)]
pub struct Stats {
    pub pos: usize,
    pub neg: usize,
}
impl Stats {
    pub fn count(&self) -> usize {
        self.pos + self.neg
    }
    pub fn rate(&self) -> Option<f64> {
        (self.count() > 0).then(|| self.pos as f64 / self.count() as f64)
    }
}
pub fn stats(days: &Days, (a, b): (Date, Date)) -> Stats {
    let mut s = Stats::default();
    for (_, m) in days.range(a..=b) {
        match m.value {
            1 => s.pos += 1,
            -1 => s.neg += 1,
            _ => (),
        }
    }
    s
}
pub fn pct(x: Option<f64>) -> String {
    x.map_or_else(|| "—".into(), |v| format!("{:.2}%", v * 100.))
}
pub struct Forecast {
    pub annual: Stats,
    pub run: i32,
    pub wins: usize,
    pub matches: usize,
    pub estimate: Option<f64>,
}
pub fn forecast(days: &Days, today: Date) -> Forecast {
    let end = if mood(days, today) != 0 {
        today
    } else {
        shift(today, -1)
    };
    let start = shift(end, -364);
    let annual = stats(days, (start, end));
    let mut samples = BTreeMap::new();
    let mut run: i32 = 0;
    for i in 0..365 {
        let v = mood(days, shift(start, i)) as i32;
        if v != 0 && run != 0 {
            let (wins, total) = samples.entry(run).or_insert((0, 0));
            *wins += usize::from(v == 1);
            *total += 1;
        }
        run = if run.signum() == v { run + v } else { v };
    }
    let (wins, matches) = samples.get(&run).copied().unwrap_or_default();
    let estimate = annual
        .rate()
        .map(|r| (wins as f64 + 48. * r) / (matches as f64 + 48.));
    Forecast {
        annual,
        run,
        wins,
        matches,
        estimate,
    }
}
pub fn import(raw: &str, days: &Days, now: Date) -> Option<(Days, String)> {
    let file: serde_json::Value = serde_json::from_str(raw.trim_start_matches('\u{feff}')).ok()?;
    let mut ids = std::collections::HashMap::new();
    for h in file["habits"].as_array()? {
        let v = match h["name"].as_str()?.trim().to_lowercase().as_str() {
            "positive day" => 1,
            "negative day" => -1,
            _ => continue,
        };
        ids.insert(h.get("id")?, v);
    }
    if ids.is_empty() {
        return None;
    }
    let mut rows = Days::new();
    let mut skipped = 0;
    let mut conflicts = HashSet::new();
    for c in file["completions"].as_array()? {
        let Some(&v) = ids.get(&c["habitId"]) else {
            continue;
        };
        if c["amountOfCompletions"].as_f64().unwrap_or(0.) <= 0. {
            continue;
        }
        let date = c["date"].as_str().and_then(|s| {
            if let Ok(t) = DateTime::parse_from_rfc3339(s) {
                if let Some(n) = c["timezoneOffsetInMinutes"].as_i64() {
                    return t
                        .naive_utc()
                        .checked_add_signed(Duration::try_minutes(n)?)
                        .map(|t| t.date());
                }
                return Some(t.date_naive());
            }
            s.parse()
                .ok()
                .or_else(|| s.parse::<chrono::NaiveDateTime>().ok().map(|t| t.date()))
        });
        let Some(d) = date.filter(|d| *d <= now && !days.contains_key(d)) else {
            skipped += 1;
            continue;
        };
        if rows
            .insert(d, Mark { at: 1, value: v })
            .is_some_and(|m| m.value != v)
        {
            conflicts.insert(d);
        }
    }
    for d in &conflicts {
        rows.remove(d);
    }
    let summary = format!(
        "{} new days · {} skipped · {} conflicting dates",
        rows.len(),
        skipped,
        conflicts.len()
    );
    Some((rows, summary))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn parity() {
        let d = Date::from_ymd_opt(2026, 1, 1).unwrap();
        assert_eq!(range(d, 0, 0), (shift(d, -4), shift(d, 2)));
        assert_eq!(range(d, 2, -1).0.to_string(), "2025-10-01");
        let mut days = Days::new();
        for (i, v) in [-1, -1, 1, -1, -1, 1, -1, -1].into_iter().enumerate() {
            let k = shift(d, i as i64 - 7);
            days.insert(k, mark(&days, k, v));
        }
        let f = forecast(&days, d);
        assert_eq!((f.run, f.matches, f.estimate), (-2, 2, Some(0.28)));
        assert_eq!(forecast(&days, shift(d, 2)).estimate, Some(0.25));
        let clear = mark(&days, d, -1);
        assert_eq!(clear.value, 0);
        merge(&mut days, Days::from([(d, clear)]));
        merge(&mut days, Days::from([(d, Mark { at: 1, value: 1 })]));
        assert_eq!(mood(&days, d), 0);
        let raw = r#"{"habits":[{"name":"Positive Day","id":"p"}],"completions":[{"habitId":"p","amountOfCompletions":1,"date":"2026-01-02T01:15:00Z","timezoneOffsetInMinutes":-360}]}"#;
        assert_eq!(import(raw, &Days::new(), d).unwrap().0[&d].value, 1);
        assert!(import(raw, &days, d).unwrap().0.is_empty());
    }
}
