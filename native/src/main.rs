mod day;
mod sync;
mod ui;
use chrono::{Datelike, Local, NaiveDate as Date};
use day::*;
use std::ffi::{c_char, CStr, CString};
use sync::{Client, Event, Work};
use ui::{Action, Picker};

extern "C" {
    fn run_app(snapshot: *const c_char, w: f64, h: f64);
    fn alert(title: *const c_char, body: *const c_char, confirm: bool) -> bool;
}
fn dialog(title: &str, body: &str, confirm: bool) -> bool {
    unsafe {
        alert(
            CString::new(title).unwrap().as_ptr(),
            CString::new(body).unwrap().as_ptr(),
            confirm,
        )
    }
}
struct App {
    today: Date,
    picked: Option<Date>,
    period: usize,
    offset: i32,
    custom: Option<(Date, Date)>,
    details: bool,
    picker: Option<(Picker, Date)>,
    pair: Option<String>,
    days: Days,
    actions: Vec<Action>,
    client: Option<Client>,
    pending: Days,
    status: &'static str,
    busy: bool,
    last: std::time::Instant,
}
impl App {
    fn new(client: Option<Client>) -> Self {
        let demo = client.is_none();
        let today = if demo {
            Date::from_ymd_opt(2026, 12, 25).unwrap()
        } else {
            Local::now().date_naive()
        };
        let mut app = Self {
            today,
            picked: None,
            period: 1,
            offset: 0,
            custom: None,
            details: false,
            picker: None,
            pair: None,
            days: Days::new(),
            actions: vec![],
            client,
            pending: Days::new(),
            status: "Connecting",
            busy: false,
            last: std::time::Instant::now(),
        };
        if demo {
            app.status = "Saved on Mac";
            for i in 1..365 {
                if i % 11 != 0 {
                    app.days.insert(
                        shift(today, -i),
                        Mark {
                            at: 1,
                            value: if i % 5 < 2 { -1 } else { 1 },
                        },
                    );
                }
            }
        } else {
            app.sync();
        }
        app
    }
    fn sync(&mut self) {
        if let Some(client) = &self.client {
            if self.busy {
                return;
            }
            self.last = std::time::Instant::now();
            self.busy = client.tx.send(Work::Sync(self.pending.clone())).is_ok();
            if !self.pending.is_empty() {
                self.status = "Saving";
            }
        }
    }
    fn tick(&mut self) -> bool {
        let Some(client) = &self.client else {
            return false;
        };
        let mut dirty = false;
        while let Ok(e) = client.rx.try_recv() {
            match e {
                Event::Saved(sent, mut days) => {
                    self.busy = false;
                    self.pending.retain(|k, v| sent.get(k) != Some(v));
                    merge(&mut days, self.pending.clone());
                    dirty |= self.days != days || self.status != "Saved on Mac";
                    self.days = days;
                    self.status = "Saved on Mac";
                }
                Event::Offline(sent) => {
                    self.busy = false;
                    self.status = "Offline · retrying";
                    self.last = std::time::Instant::now();
                    debug_assert!(sent.keys().all(|d| self.pending.contains_key(d)));
                    dirty = true;
                }
                Event::Code(code) => {
                    self.pair = Some(code.unwrap_or_else(|| "Server unavailable".into()));
                    dirty = true;
                }
            }
        }
        let now = Local::now().date_naive();
        if now != self.today {
            self.today = now;
            self.picker = None;
            dirty = true
        }
        if self.last.elapsed().as_secs() >= 12
            || (!self.pending.is_empty() && self.status != "Offline · retrying" && !self.busy)
        {
            self.sync()
        }
        dirty
    }
    fn update(&mut self, rows: Days) {
        merge(&mut self.days, rows.clone());
        if self.client.is_some() {
            merge(&mut self.pending, rows);
            self.sync()
        }
    }
    fn bounds(&self, p: Picker) -> (Date, Date) {
        let min = Date::from_ymd_opt(1000, 1, 1).unwrap();
        match (p, self.custom) {
            (Picker::Start, Some((_, b))) => (min, b),
            (Picker::End, Some((a, _))) => (a, self.today),
            _ => (min, self.today),
        }
    }
    fn act(&mut self, a: Action) {
        use Action::*;
        let d = self.picked.unwrap_or(self.today);
        let picker = self.picker.take();
        self.pair = None;
        match a {
            Close => (),
            Select(p, date) => match p {
                Picker::Day => self.picked = (date != self.today).then_some(date),
                Picker::Start => self.custom.as_mut().unwrap().0 = date,
                Picker::End => self.custom.as_mut().unwrap().1 = date,
            },
            Open(p, d) => self.picker = Some((p, d)),
            Move(n) => {
                if let Some((p, d)) = picker {
                    let (a, b) = self.bounds(p);
                    let (first, last) = range(d, 1, n);
                    self.picker = Some((p, first.with_day(d.day()).unwrap_or(last).clamp(a, b)))
                }
            }
            Step(n) => {
                if let Some((p, d)) = picker {
                    let (a, b) = self.bounds(p);
                    self.picker = Some((p, shift(d, n).clamp(a, b)))
                }
            }
            Record(v) => self.update(Days::from([(d, mark(&self.days, d, v))])),
            Period(p) => {
                self.period = p;
                self.offset = 0;
                self.custom = None
            }
            Offset(n) => self.offset += n,
            Custom => {
                self.custom = if self.custom.is_some() {
                    None
                } else {
                    let (a, b) = range(self.today, self.period, self.offset);
                    Some((a, b.min(self.today)))
                }
            }
            Details => self.details = !self.details,
            Pair => {
                if let Some(c) = &self.client {
                    let _ = c.tx.send(Work::Pair);
                } else {
                    self.pair = Some("Sample only".into())
                }
            }
            Import => (),
        }
    }
}
thread_local! {static APP:std::cell::OnceCell<std::cell::RefCell<App>>=const{std::cell::OnceCell::new()};}
fn with_app<T>(f: impl FnOnce(&mut App) -> T) -> T {
    APP.with(|cell| f(&mut cell.get().unwrap().borrow_mut()))
}
#[no_mangle]
extern "C" fn tick() -> bool {
    with_app(App::tick)
}
#[no_mangle]
extern "C" fn pending() -> bool {
    with_app(|app| !app.pending.is_empty())
}
#[no_mangle]
extern "C" fn scene(w: f64, h: f64) -> *mut c_char {
    with_app(|app| CString::new(ui::scene(app, w, h)).unwrap().into_raw())
}
#[no_mangle]
unsafe extern "C" fn release_scene(s: *mut c_char) {
    drop(CString::from_raw(s))
}
#[no_mangle]
extern "C" fn action(id: i32) -> bool {
    with_app(|app| {
        let a = match id {
            -1 => Action::Close,
            -2 => Action::Step(-1),
            -3 => Action::Step(1),
            -4 => Action::Step(-7),
            -5 => Action::Step(7),
            -6 => Action::Move(-1),
            -7 => Action::Move(1),
            -8 => {
                if let Some((p, d)) = app.picker {
                    Action::Select(p, d)
                } else {
                    return false;
                }
            }
            _ => match app.actions.get(id as usize) {
                Some(&a) => a,
                None => return false,
            },
        };
        app.act(a);
        matches!(a, Action::Import)
    })
}
#[no_mangle]
unsafe extern "C" fn import_file(path: *const c_char) {
    let raw = std::fs::read_to_string(CStr::from_ptr(path).to_string_lossy().as_ref()).ok();
    let data = with_app(|app| import(raw.as_deref()?, &app.days, app.today));
    match data {
        Some((rows, summary)) => {
            if dialog("Import HabitKit", &summary, !rows.is_empty()) && !rows.is_empty() {
                with_app(|app| app.update(rows))
            }
        }
        None => {
            dialog(
                "Import HabitKit",
                "Choose a HabitKit JSON export containing Positive Day or Negative Day.",
                false,
            );
        }
    }
}
fn main() {
    let args: Vec<_> = std::env::args().collect();
    let snapshot = args.iter().position(|a| a == "--snapshot");
    let path = CString::new(snapshot.map_or("", |i| args[i + 1].as_str())).unwrap();
    let size = |i: usize, default: f64| {
        snapshot
            .and_then(|j| args.get(j + i)?.parse().ok())
            .unwrap_or(default)
    };
    let client = if snapshot.is_some() || args.iter().any(|a| a == "--demo") {
        None
    } else {
        match Client::start(args.iter().any(|a| a == "--standalone")) {
            Ok(c) => Some(c),
            Err(e) => {
                eprintln!("Could not start native sync: {e}");
                std::process::exit(1)
            }
        }
    };
    APP.with(|c| assert!(c.set(std::cell::RefCell::new(App::new(client))).is_ok()));
    unsafe { run_app(path.as_ptr(), size(2, 1100.), size(3, 840.)) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;
    fn click(app: &mut App, name: &str) {
        let frame: Value = serde_json::from_str(&ui::scene(app, 1100., 840.)).unwrap();
        let hit = frame["hits"]
            .as_array()
            .unwrap()
            .iter()
            .find(|v| v[1] == name)
            .unwrap_or_else(|| panic!("missing {name}"));
        app.act(app.actions[hit[2].as_u64().unwrap() as usize]);
    }
    #[test]
    fn dashboard_actions() {
        let mut app = App::new(None);
        let today = app.today;
        click(&mut app, "Positive");
        assert_eq!(mood(&app.days, today), 1);
        click(&mut app, "Positive");
        assert_eq!(mood(&app.days, today), 0);
        click(&mut app, "Negative");
        assert_eq!(mood(&app.days, today), -1);
        click(&mut app, "Clear");
        click(&mut app, "Choose day");
        click(&mut app, "ChevronLeft");
        click(&mut app, "Nov 15, 2026");
        assert_eq!(app.picked, Some(shift(today, -40)));
        click(&mut app, "Today");
        click(&mut app, "Week");
        click(&mut app, "Previous period");
        click(&mut app, "Custom");
        assert_eq!(app.custom, Some(range(today, 0, -1)));
        click(&mut app, "Dec 13, 2026");
        click(&mut app, "Dec 15, 2026");
        assert_eq!(app.custom.unwrap().0, shift(today, -10));
        click(&mut app, "Reset");
        click(&mut app, "Pair phone");
        click(&mut app, "Close");
        assert!(app.pair.is_none());
    }
    #[test]
    fn interactive_areas_fit() {
        for w in [640., 800., 901., 1000., 1100., 1650.] {
            let mut app = App::new(None);
            for a in [
                Action::Close,
                Action::Details,
                Action::Custom,
                Action::Open(Picker::Day, app.today),
                Action::Pair,
            ] {
                app.act(a);
                let frame: Value = serde_json::from_str(&ui::scene(&mut app, w, 600.)).unwrap();
                for hit in frame["hits"].as_array().unwrap() {
                    let [x, y, b, h]: [f64; 4] = serde_json::from_value(hit[0].clone()).unwrap();
                    assert!(
                        x >= 0.
                            && y >= 0.
                            && x + b <= w
                            && y + h <= frame["height"].as_f64().unwrap(),
                        "{hit}"
                    );
                }
            }
        }
    }
}
