//! Raven: reminders on the computer and the iPhone.
//!
//! The reminders live in the Raven API (`api/` in the repository), a small .NET web API with
//! SQLite. On the computer Raven builds it once, starts it, and talks to it on this machine;
//! with "Let my iPhone connect" on (the default) it also listens on the Wi-Fi, so Raven on the
//! iPhone reaches it with the computer's address and the Secret. The iPhone keeps nothing of
//! its own: every call goes to that server.
//!
//! Every call from the window goes through `raven_call`, which only allows the API's own
//! routes (see `path_ok`).

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{fs, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{AppHandle, Manager};

#[cfg(desktop)]
mod server;

pub type Res<T> = Result<T, String>;
pub const PORT: u16 = 5086;

/// Raven's settings, kept in `<app config>/raven.json`.
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct Config {
    /// The server to use. Empty on the computer: the one Raven runs itself.
    pub url: String,
    /// The server's Secret (sent as X-Api-Key). The computer makes one on first start.
    pub key: String,
    /// Computer only: listen on the Wi-Fi so the iPhone can connect.
    pub share: bool,
    /// Computer only: the folder of your own copy of the API instead of the bundled one.
    pub dir: String,
}

impl Default for Config {
    fn default() -> Self {
        Config { url: String::new(), key: String::new(), share: true, dir: String::new() }
    }
}

pub struct State {
    pub cfg: Mutex<Config>,
    pub file: PathBuf,
}

impl State {
    pub fn get(&self) -> Config {
        self.cfg.lock().map(|c| c.clone()).unwrap_or_default()
    }
    fn save(&self, c: Config) -> Res<()> {
        if let Some(dir) = self.file.parent() {
            fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let tmp = self.file.with_extension("tmp");
        fs::write(&tmp, serde_json::to_vec_pretty(&c).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &self.file).map_err(|e| e.to_string())?;
        *self.cfg.lock().map_err(|e| e.to_string())? = c;
        Ok(())
    }
}

/// A Secret that is easy to type on a phone: 16 letters and digits, no 0/o or 1/l.
pub fn new_secret() -> Res<String> {
    const ABC: &[u8] = b"abcdefghijkmnpqrstuvwxyz23456789";
    let mut buf = [0u8; 16];
    getrandom::getrandom(&mut buf).map_err(|e| e.to_string())?;
    Ok(buf.iter().map(|b| ABC[(*b as usize) % ABC.len()] as char).collect())
}

/// What the person typed: spaces and dashes out, lower case.
pub fn clean_secret(s: &str) -> String {
    s.chars().filter(|c| c.is_ascii_alphanumeric()).collect::<String>().to_ascii_lowercase()
}

/// "192.168.1.20" or "192.168.1.20:5086" or "http://…" → "http://192.168.1.20:5086".
pub fn clean_url(s: &str) -> String {
    let s = s.trim().trim_end_matches('/');
    if s.is_empty() {
        return String::new();
    }
    let with_scheme = if s.starts_with("http://") || s.starts_with("https://") { s.to_string() } else { format!("http://{s}") };
    let host_part = with_scheme.splitn(2, "://").nth(1).unwrap_or("");
    if host_part.contains(':') || with_scheme.starts_with("https://") {
        with_scheme
    } else {
        format!("{with_scheme}:{PORT}")
    }
}

/// Only the Raven API's own routes, nothing else on that machine.
pub fn path_ok(method: &str, path: &str) -> bool {
    let (route, query) = path.split_once('?').unwrap_or((path, ""));
    let query_ok = query.is_empty() || (query.starts_with("date=") && query.len() <= 15 && query[5..].chars().all(|c| c.is_ascii_digit() || c == '-'));
    let parts: Vec<&str> = route.trim_start_matches('/').split('/').collect();
    let num = |s: &str| !s.is_empty() && s.len() < 10 && s.chars().all(|c| c.is_ascii_digit());
    let route_ok = match (method, parts.as_slice()) {
        ("GET", ["api", "reminders"] | ["api", "today"] | ["api", "week"]) => true,
        ("POST", ["api", "reminders"]) => true,
        ("POST", ["api", "reminders", id, "done"]) => num(id),
        ("DELETE", ["api", "reminders", id]) => num(id),
        _ => false,
    };
    route_ok && query_ok
}

pub fn send(url: &str, key: &str, method: &str, path: &str, body: &Option<Value>) -> Result<Value, ureq::Error> {
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(3)).timeout_read(Duration::from_secs(10)).build();
    let req = agent.request(method, &format!("{url}{path}")).set("X-Api-Key", key);
    let resp = match body {
        Some(b) if !b.is_null() => req.set("Content-Type", "application/json").send_string(&b.to_string())?,
        _ => req.call()?,
    };
    let text = resp.into_string().unwrap_or_default();
    Ok(if text.trim().is_empty() { json!({ "ok": true }) } else { serde_json::from_str(&text).unwrap_or_else(|_| json!({ "ok": true })) })
}

pub fn answer_error(e: ureq::Error) -> String {
    match e {
        ureq::Error::Status(401, _) => "The reminders server didn't accept the Secret. Check it in Settings.".into(),
        ureq::Error::Status(404, _) => "That reminder is gone.".into(),
        ureq::Error::Status(code, r) => {
            let detail = r.into_string().unwrap_or_default();
            format!("The reminders server answered {code}. {}", detail.chars().take(160).collect::<String>())
        }
        ureq::Error::Transport(t) => format!("Can't reach the reminders server ({}).", t.kind()),
    }
}

/// The computer's address on the Wi-Fi, for the iPhone. Nothing is sent: a UDP "connect"
/// only asks the system which local address it would use.
fn lan_ip() -> Option<String> {
    let s = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    s.connect("10.255.255.255:9").ok()?;
    let ip = s.local_addr().ok()?.ip();
    (!ip.is_loopback() && !ip.is_unspecified()).then(|| ip.to_string())
}

fn info(app: &AppHandle) -> Value {
    let c = app.state::<State>().get();
    let desktop = cfg!(desktop);
    json!({
        "platform": if desktop { "desktop" } else { "ios" },
        "version": app.package_info().version.to_string(),
        "url": c.url,
        "key": c.key,
        "share": c.share,
        "dir": c.dir,
        "port": PORT,
        "server": server_status(),
        "lan": if desktop && c.share { lan_ip().map(|ip| format!("{ip}:{PORT}")) } else { None },
    })
}

fn server_status() -> String {
    #[cfg(desktop)]
    {
        server::status()
    }
    #[cfg(not(desktop))]
    {
        String::new()
    }
}

#[tauri::command]
fn raven_info(app: AppHandle) -> Value {
    info(&app)
}

#[tauri::command]
async fn raven_save(app: AppHandle, patch: Value) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let st = app.state::<State>();
        let old = st.get();
        let mut c = old.clone();
        if let Some(v) = patch["url"].as_str() {
            c.url = clean_url(v);
        }
        if let Some(v) = patch["key"].as_str() {
            c.key = clean_secret(v);
        }
        if let Some(v) = patch["share"].as_bool() {
            c.share = v;
        }
        if let Some(v) = patch["dir"].as_str() {
            c.dir = v.trim().to_string();
        }
        st.save(c.clone())?;
        #[cfg(desktop)]
        if c.share != old.share || c.dir != old.dir || c.key != old.key {
            server::restart(&app);
        }
        Ok(info(&app))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// One call to the reminders server.
#[tauri::command]
async fn raven_call(app: AppHandle, method: String, path: String, body: Option<Value>) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let method = method.to_ascii_uppercase();
        if !path_ok(&method, &path) {
            return Err("That isn't a reminders call.".to_string());
        }
        #[cfg(desktop)]
        {
            server::call(&app, &method, &path, body)
        }
        #[cfg(not(desktop))]
        {
            let c = app.state::<State>().get();
            if c.url.is_empty() || c.key.is_empty() {
                return Err("Connect to your computer first: Settings, then its address and Secret.".to_string());
            }
            send(&c.url, &c.key, &method, &path, &body).map_err(answer_error)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Raven draws its own title bar (winbar.js), like DotBase. gtk-nocsd, preloaded on some KDE
/// desktops, would make the desktop add its own as well, so Raven starts itself again without it.
/// The window class "raven" matches the launcher (StartupWMClass=raven), so the dock and the
/// window switcher show Raven's icon instead of a generic one.
#[cfg(target_os = "linux")]
fn linux_window_setup() {
    if let Some(pre) = std::env::var_os("LD_PRELOAD") {
        let pre = pre.to_string_lossy().into_owned();
        if pre.contains("nocsd") {
            let rest: Vec<&str> = pre.split([' ', ':']).filter(|p| !p.is_empty() && !p.contains("nocsd")).collect();
            if let Ok(exe) = std::env::current_exe() {
                use std::os::unix::process::CommandExt;
                let mut c = std::process::Command::new(exe);
                c.args(std::env::args_os().skip(1)).env_remove("GTK_CSD");
                if rest.is_empty() {
                    c.env_remove("LD_PRELOAD");
                } else {
                    c.env("LD_PRELOAD", rest.join(":"));
                }
                let e = c.exec(); // only returns if it failed
                eprintln!("raven: could not restart without gtk-nocsd: {e}");
            }
        }
    }
    gtk::glib::set_prgname(Some("raven"));
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    linux_window_setup();
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default();
    #[cfg(mobile)]
    {
        builder = builder.plugin(tauri_plugin_opener::init());
    }
    builder
        .setup(|app| {
            let file = app.path().app_config_dir()?.join("raven.json");
            let mut cfg: Config = fs::read(&file).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
            let fresh = cfg.key.is_empty() && cfg!(desktop);
            if fresh {
                cfg.key = new_secret().map_err(|e| Box::<dyn std::error::Error>::from(e))?;
            }
            let st = State { cfg: Mutex::new(cfg.clone()), file };
            if fresh {
                st.save(cfg).map_err(|e| Box::<dyn std::error::Error>::from(e))?;
            }
            app.manage(st);
            #[cfg(desktop)]
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || server::ensure(&handle));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![raven_info, raven_save, raven_call])
        .build(tauri::generate_context!())
        .expect("Raven could not start")
        .run(|_app, _event| {
            #[cfg(desktop)]
            if let tauri::RunEvent::Exit = _event {
                server::stop();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_reminder_routes() {
        assert!(path_ok("GET", "/api/today"));
        assert!(path_ok("GET", "/api/week?date=2026-12-29"));
        assert!(path_ok("POST", "/api/reminders/12/done?date=2026-12-29"));
        assert!(path_ok("DELETE", "/api/reminders/3"));
        assert!(path_ok("POST", "/api/reminders"));
        assert!(!path_ok("GET", "/mcp/x"));
        assert!(!path_ok("DELETE", "/api/reminders"));
        assert!(!path_ok("GET", "/api/week?date=x&y=1"));
        assert!(!path_ok("POST", "/api/reminders/../../x/done"));
    }

    #[test]
    fn typed_addresses_and_secrets() {
        assert_eq!(clean_url("192.168.1.20"), "http://192.168.1.20:5086");
        assert_eq!(clean_url(" 192.168.1.20:5086/ "), "http://192.168.1.20:5086");
        assert_eq!(clean_url("http://pc.local:6000"), "http://pc.local:6000");
        assert_eq!(clean_url(""), "");
        assert_eq!(clean_secret("abcd EFGH-ijkm npqr"), "abcdefghijkmnpqr");
        let s = new_secret().unwrap();
        assert_eq!(s.len(), 16);
        assert!(s.chars().all(|c| c.is_ascii_alphanumeric() && !"0o1l".contains(c)));
    }
}
