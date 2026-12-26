// Layout in AppKit points, measured against the web dashboard at 100% zoom.
use crate::{day::*, App};
use chrono::{Datelike, NaiveDate as Date};
use serde_json::{json, Value};
#[derive(Clone, Copy, PartialEq)]
pub enum Picker {
    Day,
    Start,
    End,
}
#[derive(Clone, Copy)]
pub enum Action {
    Close,
    Select(Picker, Date),
    Open(Picker, Date),
    Move(i32),
    Step(i64),
    Record(i8),
    Period(usize),
    Offset(i32),
    Custom,
    Details,
    Pair,
    Import,
}
use Action::*;
const WHITE: &str = "f6f6fa";
const DIM: &str = "aaa9b4";
const PURPLE: &str = "a59cff";
const GREEN: &str = "44df88";
const RED: &str = "ff7479";
const PANEL: &str = "1b1b1f";
type Rect = [f64; 4];
fn pretty(d: Date) -> String {
    d.format("%b %-d, %Y").to_string()
}
#[derive(Default)]
struct Canvas {
    ops: Vec<Value>,
    hits: Vec<Value>,
    actions: Vec<Action>,
}
impl Canvas {
    fn rect(&mut self, r: Rect, radius: f64, fill: &str, line: &str) {
        self.ops.push(json!(["rect", r, radius, fill, line]))
    }
    #[allow(clippy::too_many_arguments)]
    fn text(
        &mut self,
        x: f64,
        y: f64,
        t: impl ToString,
        size: i32,
        weight: i32,
        color: &str,
        align: i32,
    ) {
        self.ops.push(json!([
            "text",
            x,
            y,
            t.to_string(),
            size,
            weight,
            color,
            align
        ]))
    }
    fn icon(&mut self, x: f64, y: f64, name: &str, size: f64, color: &str) {
        self.ops.push(json!(["icon", x, y, name, size, color]))
    }
    fn hit(&mut self, r: Rect, label: &str, a: Action) {
        self.hits.push(json!([r, label, self.actions.len()]));
        self.actions.push(a)
    }
    fn button(&mut self, r: Rect, label: &str, icon: &str, a: Action) {
        let [x, y, w, h] = r;
        self.rect(r, 13., "28282e", "ffffff0d");
        let cy = y + h / 2.;
        if !icon.is_empty() {
            self.icon(
                if label.is_empty() {
                    x + w / 2.
                } else {
                    x + 26.
                },
                cy,
                icon,
                19.,
                WHITE,
            )
        }
        if !label.is_empty() {
            self.text(
                x + w / 2. + if icon.is_empty() { 0. } else { 14.5 },
                cy,
                label,
                14,
                650,
                WHITE,
                0,
            )
        }
        self.hit(
            r,
            if icon == "X" {
                "Close"
            } else if label.is_empty() {
                "Choose day"
            } else {
                label
            },
            a,
        )
    }
    fn title(&mut self, x: f64, y: f64, name: &str, label: &str) {
        self.icon(x + 11.5, y, name, 23., PURPLE);
        self.text(x + 33., y, label, 19, 700, WHITE, -1)
    }
    fn modal(&mut self) {
        self.actions.clear();
        self.hits.clear()
    }
}
pub fn scene(app: &mut App, w: f64, h: f64) -> String {
    let mut c = Canvas::default();
    let width = (w * 0.94).min(990.);
    let x = (w - width) / 2.;
    let right = x + width;
    let top = h * 0.04;
    let stack = w <= 900.;
    let pad = if stack { 21. } else { 31. };
    let py = if stack { 21. } else { 27. };
    let l = x + pad;
    let r = right - pad;
    let inner = r - l;
    let cy = top + 21.5;
    c.icon(x + 19., cy, "logo", 38., "");
    c.text(x + 52., cy, "MyDay", 29, 700, WHITE, -1);
    if !stack {
        c.text(right - 335., cy, app.status, 13, 550, DIM, 1)
    }
    c.button(
        [right - 311., top, 166., 43.],
        "Import HabitKit",
        "Upload",
        Import,
    );
    c.button(
        [right - 135., top, 135., 43.],
        "Pair phone",
        "Smartphone",
        Pair,
    );
    let y = top + 69.;
    let grid_y = y + py + 87.;
    let weeks = (((w - 100.) / 21.).floor() as i64).clamp(12, 42);
    let step = (inner - 29. + 4.) / weeks as f64;
    let actions_y = grid_y + step * 7. - 4. + 25.;
    let bottom = actions_y + 52. + py;
    c.rect([x, y, width, bottom - y], 26., "hero", "303036");
    let d = app.picked.unwrap_or(app.today);
    let heading = if d == app.today {
        "Today".into()
    } else {
        d.format("%A").to_string()
    };
    let hy = y + py + 21.5;
    c.title(l, hy, "CalendarDays", &heading);
    c.ops.push(json!(["after", pretty(d)]));
    if app.picked.is_some() {
        c.button(
            [r - 127., y + py, 74., 43.],
            "Today",
            "",
            Select(Picker::Day, app.today),
        )
    }
    c.button(
        [r - 43., y + py, 43., 43.],
        "",
        "CalendarDays",
        Open(Picker::Day, d),
    );
    let end = if d < shift(app.today, -7 * (weeks - 1) + 6) {
        d
    } else {
        app.today
    };
    let start = shift(sunday(end), -7 * (weeks - 1));
    for (i, label) in ["Sun", "Tue", "Thu", "Sat"].iter().enumerate() {
        c.text(
            l,
            grid_y + 7. + (7. * step - 18.) * i as f64 / 3.,
            label,
            11,
            550,
            DIM,
            -1,
        );
    }
    for col in 0..weeks {
        let first = shift(start, col * 7);
        let gx = l + 29. + step * col as f64;
        if col < weeks - 2 && first.day() <= 7 {
            c.text(gx, grid_y - 16., first.format("%b"), 11, 550, DIM, -1)
        }
        for row in 0..7 {
            let day = shift(first, row);
            let gy = grid_y + step * row as f64;
            let (color, label) = match mood(&app.days, day) {
                1 => (GREEN, "Positive"),
                -1 => (RED, "Negative"),
                _ => ("ffffff12", "Unmarked"),
            };
            let side = step - 4.;
            let rect = [gx, gy, side, side];
            c.rect(
                rect,
                side * 0.28,
                if day > app.today { "ffffff05" } else { color },
                "",
            );
            if day == d {
                c.ops.push(json!(["outline", rect]))
            }
            if day <= app.today {
                c.hit(
                    rect,
                    &format!("{} · {label}", pretty(day)),
                    Select(Picker::Day, day),
                )
            }
        }
    }
    let value = mood(&app.days, d);
    let ay = actions_y + 26.;
    c.text(
        l,
        ay,
        if value == 0 {
            "How was your day?"
        } else {
            "Day recorded"
        },
        17,
        700,
        WHITE,
        -1,
    );
    if value != 0 {
        c.text(l + 135., ay, "Clear", 13, 650, "cccccc", -1);
        c.hit([l + 120., ay - 20., 65., 40.], "Clear", Record(0))
    }
    let bw = inner * 0.24;
    for (bx, v, label, icon, fg, bg, border) in [
        (
            r - bw * 2. - 10.,
            -1,
            "Negative",
            "Frown",
            RED,
            "42292e",
            "5c363a",
        ),
        (r - bw, 1, "Positive", "Smile", GREEN, "233d32", "345644"),
    ] {
        let rect = [bx, actions_y, bw, 52.];
        let center = bx + bw / 2.;
        c.rect(rect, 13., bg, if v == value { fg } else { border });
        c.icon(
            center - if v == 1 { 35. } else { 40. },
            ay,
            if v == value { "Check" } else { icon },
            19.,
            fg,
        );
        c.text(center + 14.5, ay, label, 16, 650, fg, 0);
        c.hit(rect, label, Record(v))
    }
    let ty = bottom + 18.;
    let left = if stack { width } else { (width - 18.) / 2.15 };
    let height = 231.5 + 2. * py + if app.details { 110. } else { 0. };
    let by = if stack { ty + height + 18. } else { ty };
    let bx = if stack { x } else { x + left + 18. };
    let bh = if stack { 219. + 2. * py } else { height };
    c.rect([x, ty, left, height], 26., PANEL, "303036");
    c.rect([bx, by, right - bx, bh], 26., PANEL, "303036");
    outlook(&mut c, app, l, ty + py, (left - pad * 2.).min(420.));
    let anchor = breakdown(&mut c, app, bx + pad, by + py, r);
    let mut content = (by + bh + top).max(h);
    if let Some((p, cursor)) = app.picker {
        let (px, py) = if p == Picker::Day {
            (r - 304., y + py + 51.)
        } else {
            (
                if p == Picker::Start {
                    anchor.0
                } else {
                    r - 304.
                },
                anchor.1,
            )
        };
        let py = if py + 360. > content { py - 406. } else { py };
        content = content.max(py + 365.);
        calendar(&mut c, app, p, cursor, px, py);
    }
    if let Some(code) = &app.pair {
        c.modal();
        let mx = w / 2. - 190.;
        let my = h / 2. - 110.;
        c.rect([0., 0., w, content], 0., "000000aa", "");
        c.rect([mx, my, 380., 220.], 26., PANEL, "303036");
        c.text(
            mx + 30.,
            my + 48.,
            "Pair your Android phone",
            17,
            700,
            WHITE,
            -1,
        );
        c.text(
            mx + 30.,
            my + 94.,
            "Connect to Tailscale and enter this private",
            14,
            400,
            WHITE,
            -1,
        );
        c.text(
            mx + 30.,
            my + 116.,
            "code in MyDay settings.",
            14,
            400,
            WHITE,
            -1,
        );
        c.text(mx + 30., my + 166., code, 20, 650, PURPLE, -1);
        c.button([mx + 306., my + 24., 43., 43.], "", "X", Close);
    }
    app.actions = c.actions;
    json!({"height":content,"ops":c.ops,"hits":c.hits,"modal":app.pair.is_some()||app.picker.is_some()}).to_string()
}
fn outlook(c: &mut Canvas, app: &App, l: f64, y: f64, width: f64) {
    let f = forecast(&app.days, app.today);
    c.title(
        l,
        y + 13.,
        "Sparkles",
        if mood(&app.days, app.today) == 0 {
            "Today’s outlook"
        } else {
            "Tomorrow’s outlook"
        },
    );
    let cy = y + 118.;
    c.ops.push(json!(["ring", l + 65., cy, f.estimate]));
    c.text(l + 65., cy - 9., f.run.abs(), 29, 750, WHITE, 0);
    c.text(l + 65., cy + 20., "day streak", 13, 550, DIM, 0);
    for (dy, text, color, rate) in [
        (-21., "Positive", GREEN, f.estimate),
        (21., "Negative", RED, f.estimate.map(|v| 1. - v)),
    ] {
        c.text(l + 155., cy + dy, text, 14, 400, WHITE, -1);
        c.text(l + width, cy + dy, pct(rate), 19, 700, color, 1);
    }
    let summary = if f.annual.count() == 0 {
        "Record a day to see an estimate".into()
    } else {
        format!("{} days logged in the past year", f.annual.count())
    };
    c.text(
        l,
        y + 221.,
        if app.details { "▼" } else { "▶" },
        10,
        550,
        DIM,
        -1,
    );
    c.text(l + 14., y + 221., &summary, 13, 550, DIM, -1);
    c.hit([l, y + 207., width, 28.], &summary, Details);
    if app.details {
        let streak = if f.run == 0 {
            String::new()
        } else {
            format!(
                "After {} {} in a row, {} of {} observed follow-ups were positive. ",
                f.run.abs(),
                if f.run > 0 { "positive" } else { "negative" },
                f.wins,
                f.matches
            )
        };
        c.ops.push(json!(["paragraph",[l,y+238.,width,104.],format!("Annual positive rate {}. {streak}The annual rate counts as 48 observations. Gaps reset streaks.",pct(f.annual.rate()))]));
    }
}
fn breakdown(c: &mut Canvas, app: &App, l: f64, y: f64, r: f64) -> (f64, f64) {
    let width = r - l;
    let custom = app.custom.is_some();
    c.title(l, y + 13., "ChartNoAxesColumn", "Day breakdown");
    let label = if custom { "Reset" } else { "Custom" };
    c.text(r - 3., y + 13., label, 14, 650, PURPLE, 1);
    c.hit([r - 65., y, 65., 27.], label, Custom);
    c.rect([l, y + 46., width, 43.], 13., "121215", "");
    let tab = (width - 8.) / 4.;
    for (i, t) in ["Week", "Month", "Quarter", "Year"].iter().enumerate() {
        let x = l + 4. + tab * i as f64;
        let rect = [x, y + 50., tab, 35.];
        let active = !custom && i == app.period;
        if active {
            c.rect(rect, 10., "353344", "")
        }
        c.text(
            x + tab / 2.,
            y + 67.5,
            t,
            14,
            650,
            if active { "d4d0ff" } else { DIM },
            0,
        );
        c.hit(rect, t, Period(i))
    }
    let (a, b) = app
        .custom
        .unwrap_or_else(|| range(app.today, app.period, app.offset));
    let center = (l + r) / 2.;
    if custom {
        let bw = width / 2. - 15.;
        for (x, date, p) in [(l, a, Picker::Start), (r - bw, b, Picker::End)] {
            let rect = [x, y + 101., bw, 39.];
            let active = app.picker.is_some_and(|(k, _)| p == k);
            c.rect(
                rect,
                13.,
                if active { "353344" } else { "28282e" },
                "ffffff0d",
            );
            c.text(x + 11., y + 120.5, pretty(date), 13, 650, WHITE, -1);
            c.icon(x + bw - 20., y + 120.5, "CalendarDays", 19., WHITE);
            c.hit(rect, &pretty(date), Open(p, date))
        }
        c.text(center, y + 120.5, "–", 14, 400, WHITE, 0);
    } else {
        c.icon(l + 14.5, y + 115.5, "ChevronLeft", 19., DIM);
        c.hit([l, y + 101., 29., 29.], "Previous period", Offset(-1));
        c.icon(
            r - 14.5,
            y + 115.5,
            "ChevronRight",
            19.,
            if app.offset < 0 { DIM } else { "48484c" },
        );
        if app.offset < 0 {
            c.hit([r - 29., y + 101., 29., 29.], "Next period", Offset(1))
        }
        c.text(
            center,
            y + 115.5,
            format!("{} – {}", pretty(a), pretty(b)),
            14,
            650,
            WHITE,
            0,
        );
    }
    let s = stats(&app.days, (a, b));
    let bar_y = y + if custom { 152. } else { 142. };
    c.ops.push(json!(["bar", [l, bar_y, width, 10.], s.rate()]));
    for (x, align, rate, n, label, color) in [
        (l, -1, s.rate(), s.pos, "positive", GREEN),
        (r, 1, s.rate().map(|v| 1. - v), s.neg, "negative", RED),
    ] {
        c.text(x, bar_y + 40., pct(rate), 22, 700, color, align);
        c.text(x, bar_y + 64., format!("{n} {label}"), 13, 550, DIM, align);
    }
    (l, y + 148.)
}
fn calendar(c: &mut Canvas, app: &App, p: Picker, d: Date, x: f64, y: f64) {
    c.modal();
    let (a, b) = app.bounds(p);
    let (first, last) = range(d, 1, 0);
    let skip = first.weekday().num_days_from_sunday();
    let rows = (skip + last.day()).div_ceil(7);
    let end = y + 84. + rows as f64 * 39.;
    c.rect(
        [x, y, 304., end - y + if b == app.today { 48. } else { 14. }],
        20.,
        PANEL,
        "38383f",
    );
    c.text(x + 152., y + 31., d.format("%B %Y"), 14, 700, WHITE, 0);
    for (dx, n, name) in [
        (31., -12, "ChevronsLeft"),
        (64., -1, "ChevronLeft"),
        (240., 1, "ChevronRight"),
        (273., 12, "ChevronsRight"),
    ] {
        let (lo, hi) = range(d, 1, n);
        let enabled = hi >= a && lo <= b;
        c.icon(
            x + dx,
            y + 31.,
            name,
            19.,
            if enabled { WHITE } else { "55555a" },
        );
        if enabled {
            c.hit([x + dx - 16., y + 15., 32., 32.], name, Move(n))
        }
    }
    for (i, t) in ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
        .iter()
        .enumerate()
    {
        c.text(x + 33. + i as f64 * 39.5, y + 68., t, 12, 650, DIM, 0)
    }
    for day in 1..=last.day() {
        let date = first.with_day(day).unwrap();
        let i = skip + day - 1;
        let dx = x + 15. + (i % 7) as f64 * 39.5;
        let dy = y + 84. + (i / 7) as f64 * 39.;
        let rect = [dx, dy, 36., 36.];
        let enabled = date >= a && date <= b;
        c.rect(
            rect,
            11.,
            if date == d { PURPLE } else { "" },
            if date == app.today { PURPLE } else { "" },
        );
        c.text(
            dx + 18.,
            dy + 18.,
            day,
            14,
            650,
            if !enabled {
                "55555a"
            } else if date == d {
                "171524"
            } else {
                WHITE
            },
            0,
        );
        if enabled {
            c.hit(rect, &pretty(date), Select(p, date))
        }
    }
    if b == app.today {
        c.text(x + 282., end + 18., "Today", 14, 650, PURPLE, 1);
        c.hit([x + 220., end, 70., 34.], "Today", Select(p, app.today))
    }
}
