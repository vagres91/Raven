//! The computer runs the Raven API itself.
//!
//! Since 1.0.1 the release carries the server ready to run (`server/RavenApi`, published
//! self-contained in CI), so no .NET SDK is needed: Raven copies it to its data folder and starts
//! it there. Without it (a build from source), Raven copies the API's source (`api/`) to its data
//! folder, builds it once with `dotnet build` (again only when a new Raven brings new source),
//! and starts the built server there. Either way it gets the Secret from Settings and keeps
//! reminders.db in the same folder. With "Let my iPhone
//! connect" on, the server listens on every address of this computer (port 5086), otherwise
//! only on this computer. It stops when Raven closes.

use crate::{answer_error, send, Res, State, PORT};
use serde_json::Value;
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};

const BUNDLED: &[(&str, &str)] = &[
    ("RavenApi.csproj", include_str!("../../api/RavenApi.csproj")),
    ("Models.cs", include_str!("../../api/Models.cs")),
    ("Program.cs", include_str!("../../api/Program.cs")),
    ("ReminderService.cs", include_str!("../../api/ReminderService.cs")),
    ("ReminderTools.cs", include_str!("../../api/ReminderTools.cs")),
    ("Seed.cs", include_str!("../../api/Seed.cs")),
    ("appsettings.json", include_str!("../../api/appsettings.json")),
];

static CHILD: Mutex<Option<Child>> = Mutex::new(None);
static STATUS: Mutex<String> = Mutex::new(String::new());
/// One start at a time.
static STARTING: Mutex<()> = Mutex::new(());

fn set_status(s: impl Into<String>) {
    if let Ok(mut st) = STATUS.lock() {
        *st = s.into();
    }
}

pub fn status() -> String {
    STATUS.lock().map(|s| s.clone()).unwrap_or_default()
}

fn cmd(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // no console window
    }
    c.stdin(Stdio::null());
    c
}

fn local_url() -> String {
    format!("http://127.0.0.1:{PORT}")
}

/// The server this computer talks to: your own address if one is set, otherwise its own.
fn target(app: &AppHandle) -> (String, String, bool) {
    let c = app.state::<State>().get();
    if c.url.is_empty() {
        (local_url(), c.key, true)
    } else {
        (c.url, c.key, false)
    }
}

/// Source folder, build folder and the server's dll.
fn prepare(app: &AppHandle) -> Res<(PathBuf, PathBuf, String)> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let own = app.state::<State>().get().dir;
    if !own.is_empty() {
        let dir = PathBuf::from(&own);
        let proj = fs::read_dir(&dir)
            .map_err(|_| format!("Can't open the folder {own}."))?
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .find(|p| p.extension().map(|x| x == "csproj").unwrap_or(false))
            .ok_or_else(|| format!("There's no .csproj in {own}."))?;
        let name = proj.file_stem().unwrap_or_default().to_string_lossy().to_string();
        return Ok((dir, data.join("own-api-build"), format!("{name}.dll")));
    }
    let dir = data.join("api");
    let mut changed = false;
    for (name, text) in BUNDLED {
        let file = dir.join(name);
        if fs::read_to_string(&file).ok().as_deref() != Some(*text) {
            fs::create_dir_all(file.parent().unwrap_or(&dir)).map_err(|e| e.to_string())?;
            fs::write(&file, text).map_err(|e| e.to_string())?;
            changed = true;
        }
    }
    let out = dir.join("build");
    if changed {
        let _ = fs::remove_dir_all(&out);
    }
    Ok((dir, out, "RavenApi.dll".into()))
}

fn build(dir: &Path, out: &Path, dll: &str, own: bool) -> Res<()> {
    if !own && out.join(dll).is_file() {
        return Ok(());
    }
    set_status("building");
    let res = cmd("dotnet")
        .args(["build", "-c", "Release", "-o"])
        .arg(out)
        .current_dir(dir)
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .output();
    match res {
        Err(_) => Err("Raven needs the .NET 10 SDK to run your reminders. Install it from dotnet.microsoft.com, then open Raven again.".into()),
        Ok(o) if !o.status.success() => {
            let msg = String::from_utf8_lossy(&o.stderr);
            Err(format!("Building the reminders server failed. {}", msg.lines().last().unwrap_or("").chars().take(200).collect::<String>()))
        }
        Ok(_) => Ok(()),
    }
}

/// The server that came with the release, copied next to the reminders so it can run (the
/// install folder may be read-only, and a copy keeps the file's run permission). Copied again
/// when a new Raven brings a different one.
fn bundled_server(app: &AppHandle) -> Option<PathBuf> {
    let name = if cfg!(windows) { "RavenApi.exe" } else { "RavenApi" };
    let src = app.path().resource_dir().ok()?.join("server").join(name);
    let meta = fs::metadata(&src).ok()?;
    if !meta.is_file() || meta.len() == 0 {
        return None;
    }
    let dest_dir = app.path().app_data_dir().ok()?.join("server");
    let dest = dest_dir.join(name);
    let same = fs::metadata(&dest).map(|d| d.len() == meta.len()).unwrap_or(false)
        && fs::read(&dest).ok() == fs::read(&src).ok();
    if !same {
        fs::create_dir_all(&dest_dir).ok()?;
        let tmp = dest_dir.join(format!("{name}.new"));
        fs::copy(&src, &tmp).ok()?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&tmp, fs::Permissions::from_mode(0o755)).ok()?;
        }
        fs::rename(&tmp, &dest).ok()?;
    }
    Some(dest)
}

fn spawn(app: &AppHandle) -> Res<()> {
    let _one = STARTING.lock().map_err(|e| e.to_string())?;
    let (url, key, ours) = target(app);
    if !ours || send(&url, &key, "GET", "/api/today", &None).is_ok() {
        return Ok(());
    }
    let own = !app.state::<State>().get().dir.is_empty();
    let (dir, out, dll) = prepare(app)?;
    // The ready-made server from the release, unless you pointed Raven at your own copy.
    let ready = if own { None } else { bundled_server(app) };
    if ready.is_none() {
        build(&dir, &out, &dll, own)?;
    }
    set_status("starting");
    let share = app.state::<State>().get().share;
    let listen = if share { format!("http://0.0.0.0:{PORT}") } else { local_url() };
    let mut c = match &ready {
        Some(exe) => cmd(&exe.to_string_lossy()),
        None => {
            let mut c = cmd("dotnet");
            c.arg(out.join(&dll));
            c
        }
    };
    let child = c
        .args(["--urls", &listen])
        .current_dir(&dir)
        .env("Secret", &key)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| if ready.is_some() {
            "Raven couldn't start its reminders server. Open Raven again, or reinstall it from the Store.".to_string()
        } else {
            "Raven couldn't start the reminders server. Is the .NET 10 SDK installed?".to_string()
        })?;
    if let Ok(mut c) = CHILD.lock() {
        *c = Some(child);
    }
    Ok(())
}

/// Starts the server if it isn't answering. Runs when Raven opens.
pub fn ensure(app: &AppHandle) {
    match spawn(app) {
        Ok(()) => set_status("ready"),
        Err(e) => set_status(format!("error: {e}")),
    }
}

pub fn stop() {
    if let Ok(mut c) = CHILD.lock() {
        if let Some(mut child) = c.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

/// After a change in Settings: stop and start again with the new Secret, folder or sharing.
pub fn restart(app: &AppHandle) {
    stop();
    std::thread::sleep(Duration::from_millis(400));
    let handle = app.clone();
    std::thread::spawn(move || ensure(&handle));
}

/// One call, starting the server and waiting for it when it isn't up yet.
pub fn call(app: &AppHandle, method: &str, path: &str, body: Option<Value>) -> Res<Value> {
    let deadline = Instant::now() + Duration::from_secs(120);
    let mut tried = false;
    loop {
        let (url, key, ours) = target(app);
        match send(&url, &key, method, path, &body) {
            Ok(v) => return Ok(v),
            Err(ureq::Error::Transport(_)) if ours => {
                if !tried {
                    tried = true;
                    if let Err(e) = spawn(app) {
                        set_status(format!("error: {e}"));
                        return Err(e);
                    }
                }
                if Instant::now() > deadline {
                    return Err("The reminders server is still starting. The first start builds it, which can take a few minutes. Try again soon.".into());
                }
                std::thread::sleep(Duration::from_millis(1500));
            }
            Err(e) => return Err(answer_error(e)),
        }
    }
}
