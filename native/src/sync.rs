use crate::day::*;
use chrono::Utc;
use std::{
    fs,
    io::{self, Read, Write},
    os::unix::fs::OpenOptionsExt,
    path::Path,
    sync::mpsc::{self, Receiver, Sender},
    thread,
    time::Duration,
};
use tiny_http::{Method, Request, Response, Server};

pub enum Work {
    Sync(Days),
    Pair,
}
pub enum Event {
    Saved(Days, Days),
    Offline(Days),
    Code(Option<String>),
}
pub struct Client {
    pub tx: Sender<Work>,
    pub rx: Receiver<Event>,
}
fn save(path: &Path, data: &[u8]) -> io::Result<()> {
    let temp = path.with_extension("native.tmp");
    let mut f = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&temp)?;
    let result = (|| {
        f.write_all(data)?;
        f.sync_all()?;
        fs::rename(&temp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}
impl Client {
    pub fn start(standalone: bool) -> Result<Self, String> {
        let home = std::env::var_os("MYDAY_HOME")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|| {
                std::path::PathBuf::from(std::env::var_os("HOME").unwrap()).join(".myday")
            });
        let key = if standalone {
            let port = if std::env::var_os("MYDAY_HOME").is_some() {
                std::env::var("MYDAY_TEST_PORT")
                    .map_or(Ok(3021), |v| v.parse::<u16>())
                    .map_err(|_| "Invalid test port")?
            } else {
                3021
            };
            Some(serve(&home, port).map_err(|e| e.to_string())?)
        } else {
            None
        };
        let (tx, requests) = mpsc::channel();
        let (events, rx) = mpsc::channel();
        thread::spawn(move || {
            let agent: ureq::Agent = ureq::Agent::config_builder()
                .proxy(None)
                .max_redirects(0)
                .timeout_global(Some(Duration::from_secs(5)))
                .build()
                .into();
            for task in requests {
                let event = match task {
                    Work::Pair => Event::Code(key.as_ref().map(|(k, _)| k.clone()).or_else(|| {
                        let mut res = agent.get("http://127.0.0.1:3020/pair").call().ok()?;
                        let body: serde_json::Value = res.body_mut().read_json().ok()?;
                        Some(body["code"].as_str()?.into())
                    })),
                    Work::Sync(sent) => {
                        let request = if let Some((k, url)) = &key {
                            agent
                                .post(url.as_str())
                                .header("Authorization", format!("Bearer {k}"))
                        } else {
                            agent.post("http://127.0.0.1:3020/sync")
                        };
                        match request
                            .header("Content-Type", "application/json")
                            .send_json(&sent)
                            .and_then(|mut r| r.body_mut().read_json())
                        {
                            Ok(days) => Event::Saved(sent, days),
                            Err(_) => Event::Offline(sent),
                        }
                    }
                };
                if events.send(event).is_err() {
                    break;
                }
            }
        });
        Ok(Client { tx, rx })
    }
}
// Only one process may own the phone endpoint. Bind it before touching any files.
fn serve(
    home: &Path,
    port: u16,
) -> Result<(String, String), Box<dyn std::error::Error + Send + Sync>> {
    let server = Server::http(("127.0.0.1", port))?;
    let url = format!("http://{}/sync", server.server_addr());
    fs::create_dir_all(home)?;
    let path = home.join("days.json");
    let mut days: Days = match fs::read(&path) {
        Ok(b) => serde_json::from_slice(&b)?,
        Err(e) if e.kind() == io::ErrorKind::NotFound => Days::new(),
        Err(e) => return Err(e.into()),
    };
    let pair = home.join("pair");
    if !pair.try_exists()? {
        let mut bytes = [0u8; 10];
        getrandom::fill(&mut bytes).map_err(|_| "Could not generate a pairing code")?;
        let key = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
        save(&pair, key.as_bytes())?;
    }
    let key = fs::read_to_string(pair)?.trim().to_owned();
    if key.is_empty() {
        return Err("Empty pairing code".into());
    }
    let auth = format!("Bearer {key}");
    thread::spawn(move || {
        for mut req in server.incoming_requests() {
            let (status, body) = match handle(&mut req, &auth, &mut days, &path) {
                Ok(body) => (200, body),
                Err(n) => (n, vec![]),
            };
            let _ = req.respond(
                Response::from_data(body)
                    .with_status_code(status)
                    .with_header(
                        "Content-Type: application/json"
                            .parse::<tiny_http::Header>()
                            .unwrap(),
                    )
                    .with_header(
                        "Cache-Control: no-store"
                            .parse::<tiny_http::Header>()
                            .unwrap(),
                    ),
            );
        }
    });
    Ok((key, url))
}
fn handle(req: &mut Request, auth: &str, days: &mut Days, path: &Path) -> Result<Vec<u8>, u16> {
    let header = |key: &'static str| {
        req.headers()
            .iter()
            .find(|h| h.field.equiv(key))
            .map(|h| h.value.as_str())
    };
    if header("Authorization") != Some(auth) {
        return Err(401);
    }
    if req.method() != &Method::Post || req.url() != "/sync" {
        return Err(404);
    }
    if header("Content-Type") != Some("application/json") {
        return Err(415);
    }
    let mut buf = Vec::new();
    req.as_reader()
        .take(2_000_001)
        .read_to_end(&mut buf)
        .map_err(|_| 400u16)?;
    if buf.len() > 2_000_000 {
        return Err(413);
    }
    let incoming: BTreeRows = serde_json::from_slice(&buf).map_err(|_| 400u16)?;
    let mut next = days.clone();
    let max = Utc::now().timestamp_millis() + 86_400_000;
    for (s, m) in incoming {
        let d: chrono::NaiveDate = s.parse().map_err(|_| 400u16)?;
        if s.len() != 10
            || d.to_string() != s
            || !(-1..=1).contains(&m.value)
            || !(1..=max).contains(&m.at)
        {
            return Err(400);
        }
        merge(&mut next, Days::from([(d, m)]));
    }
    let data = serde_json::to_vec(&next).map_err(|_| 500u16)?;
    if next != *days {
        save(path, &data).map_err(|_| 500u16)?;
        *days = next;
    }
    Ok(data)
}
type BTreeRows = std::collections::BTreeMap<String, Mark>;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn phone_sync() {
        let dir = std::env::temp_dir().join(format!(
            "myday-test-{}-{}",
            std::process::id(),
            Utc::now().timestamp_micros()
        ));
        let (key, url) = serve(&dir, 0).unwrap();
        let client: ureq::Agent = ureq::Agent::config_builder()
            .proxy(None)
            .http_status_as_error(false)
            .build()
            .into();
        let send = |key: &str, value: i8, at: i64| {
            client
                .post(&url)
                .header("Authorization", format!("Bearer {key}"))
                .header("Content-Type", "application/json")
                .send_json(serde_json::json!({"2026-02-01":{"at":at,"value":value}}))
                .unwrap()
        };
        assert_eq!(send("wrong", 1, 1).status(), 401);
        assert_eq!(send(&key, 2, 1).status(), 400);
        assert_eq!(send(&key, 1, 1).status(), 200);
        assert_eq!(send(&key, 0, 5).status(), 200);
        let days: Days = send(&key, -1, 4).body_mut().read_json().unwrap();
        assert_eq!(days.values().next().unwrap().value, 0);
        assert_eq!(
            days,
            serde_json::from_slice::<Days>(&fs::read(dir.join("days.json")).unwrap()).unwrap()
        );
        fs::remove_dir_all(dir).unwrap();
    }
}
