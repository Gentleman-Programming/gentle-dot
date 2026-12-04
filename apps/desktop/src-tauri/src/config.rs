//! Desktop view of `~/.nexo-dot/config.json` and the connection details the UI needs.

use serde::Serialize;
use std::ffi::OsString;
use std::path::{Path, PathBuf};

pub const DEFAULT_PORT: u16 = 4317;

/// The panel shortcut a fresh install binds, per platform (Windows avoids `Alt+Space`, its
/// window-menu key). See [`crate::platform::Os::default_shortcut`].
pub fn default_shortcut() -> &'static str {
    crate::platform::Os::CURRENT.default_shortcut()
}

/// The assistant's memory mode (SW9), spelled `shared`/`private` in `config.json`: the user's own
/// Engram (`Shared`, the default) or a private store of the assistant's own (`Private`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MemoryMode {
    Shared,
    Private,
}

impl MemoryMode {
    pub const DEFAULT: MemoryMode = MemoryMode::Shared;

    pub fn as_str(self) -> &'static str {
        match self {
            MemoryMode::Shared => "shared",
            MemoryMode::Private => "private",
        }
    }

    /// The mode a `memory_set` call asked for, or the named error that refuses anything else.
    pub fn parse(value: &str) -> Result<MemoryMode, String> {
        match value {
            "shared" => Ok(MemoryMode::Shared),
            "private" => Ok(MemoryMode::Private),
            other => Err(invalid_memory(other)),
        }
    }
}

/// The named error for a `memory` value that is neither `shared` nor `private` (SW9): it names the
/// file and the value with the daemon's own wording. Known divergence from the daemon's JS
/// `String(value)`: a JSON object or array renders as Rust JSON (`{"a":1}`, `[1,2]`) where the
/// daemon renders `[object Object]` / `1,2`; scalars and `null` match exactly.
pub fn invalid_memory(value: &str) -> String {
    format!("Invalid memory in config.json: {value}")
}

#[derive(Debug, Clone, PartialEq)]
pub struct DesktopConfig {
    pub data_dir: PathBuf,
    pub port: u16,
    pub shortcut: String,
    /// The mode `config.json` names, or the daemon's own error for a `memory` value it refuses.
    /// Never a mode in disguise: the app starts, the UI shows the error, and nothing treats it as
    /// shared (SW9).
    pub memory: Result<MemoryMode, String>,
}

/// Result of the `connection_info` command (design §9).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInfo {
    pub url: String,
    pub token: String,
    pub web_url: String,
}

/// `NEXO_DOT_DATA_DIR` (with `~` expanded) or `~/.nexo-dot`.
pub fn data_dir(env: impl Fn(&str) -> Option<String>, home: &Path) -> PathBuf {
    match env("NEXO_DOT_DATA_DIR").filter(|v| !v.is_empty()) {
        Some(dir) if dir == "~" => home.to_path_buf(),
        Some(dir) => match dir.strip_prefix("~/") {
            Some(rest) => home.join(rest),
            None => PathBuf::from(dir),
        },
        None => home.join(".nexo-dot"),
    }
}

fn valid_port(value: Option<u64>) -> Option<u16> {
    value.and_then(|port| u16::try_from(port).ok())
}

/// The file's `memory` as the daemon reads it: absent is `shared`; anything else that is not
/// `shared` or `private` (`null`, a typo, `"Private"`, a number) is its named error (SW9).
fn file_memory(file: &serde_json::Value) -> Result<MemoryMode, String> {
    match file.get("memory") {
        None => Ok(MemoryMode::DEFAULT),
        Some(serde_json::Value::String(text)) => MemoryMode::parse(text),
        Some(other) => Err(invalid_memory(&other.to_string())),
    }
}

/// Resolves the port, shortcut and memory mode: environment first, then the file, then defaults.
/// A missing or invalid file never prevents the app from starting, and neither does an invalid
/// value in it: `port` and `shortcut` fall back to their defaults, while an invalid `memory` is
/// kept as an error for the UI to show, because falling back would turn a privacy setting into
/// shared memory (SW9).
pub fn parse_config(
    data_dir: PathBuf,
    file: Option<&str>,
    env: impl Fn(&str) -> Option<String>,
) -> DesktopConfig {
    let file: serde_json::Value = file
        .and_then(|text| serde_json::from_str(text).ok())
        .filter(serde_json::Value::is_object)
        .unwrap_or_default();
    let port = valid_port(env("NEXO_DOT_PORT").and_then(|v| v.trim().parse().ok()))
        .or_else(|| valid_port(file["port"].as_u64()))
        .unwrap_or(DEFAULT_PORT);
    let shortcut = file["shortcut"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| default_shortcut())
        .to_string();
    let memory = file_memory(&file);
    DesktopConfig { data_dir, port, shortcut, memory }
}

/// Nothing names a home folder, so there is nowhere to keep the app's data.
pub const NO_HOME: &str =
    "Nexo Dot cannot find your home folder, so there is nowhere to keep its data. Set NEXO_DOT_DATA_DIR to a folder and start it again.";

/// Where Dot keeps all its data (nexo-core `reglas/stack.md`, «Datos»): `datos` beside the
/// executable, so the app can be carried in one folder. A development build (`dev_repo`) keeps it
/// at the repo root instead, because `target/` is thrown away by a clean. This is the one function
/// that decides it; everything else asks [`data_dir_now`].
pub fn portable_data_dir(exe: &Path, dev_repo: Option<&Path>) -> PathBuf {
    match dev_repo {
        Some(repo) => repo.join("datos"),
        None => exe.parent().unwrap_or(Path::new(".")).join("datos"),
    }
}

/// The repo this build came from, for a debug build: the crate is `<repo>/apps/desktop/src-tauri`.
pub fn dev_repo() -> Option<PathBuf> {
    if !cfg!(debug_assertions) {
        return None;
    }
    Path::new(env!("CARGO_MANIFEST_DIR")).ancestors().nth(3).map(Path::to_path_buf)
}

/// [`portable_data_dir`] for this process.
pub fn default_data_dir() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("nexo-dot"));
    portable_data_dir(&exe, dev_repo().as_deref())
}

/// The data dir. `NEXO_DOT_DATA_DIR` wins (servers, tests) and needs a home only when its value
/// starts with `~`; otherwise it is `portable`. Never a relative guess (W22).
pub fn resolve_data_dir(
    os: crate::platform::Os,
    env: impl Fn(&str) -> Option<OsString>,
    portable: &Path,
) -> Result<PathBuf, String> {
    let text = |key: &str| env(key).and_then(|value| value.into_string().ok());
    match text("NEXO_DOT_DATA_DIR").filter(|value| !value.is_empty()) {
        None => Ok(portable.to_path_buf()),
        Some(dir) if !dir.starts_with('~') => Ok(PathBuf::from(dir)),
        Some(_) => {
            let home = crate::platform::home_dir(os, &env).ok_or_else(|| NO_HOME.to_string())?;
            Ok(data_dir(text, &home))
        }
    }
}

/// Where builds before the «Datos» rule kept everything: `~/.nexo-dot`. Read only to migrate it.
pub fn legacy_data_dir(os: crate::platform::Os, env: impl Fn(&str) -> Option<OsString>) -> Option<PathBuf> {
    crate::platform::home_dir(os, &env).map(|home| home.join(".nexo-dot"))
}

/// The WebView2 user-data folder: every window must use the same one.
pub fn webview_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("webview")
}

/// The data dir for this process, from the real environment.
pub fn data_dir_now() -> Result<PathBuf, String> {
    resolve_data_dir(crate::platform::Os::CURRENT, |key| std::env::var_os(key), &default_data_dir())
}

/// Reads the real environment and `<data dir>/config.json`.
pub fn load_config() -> Result<DesktopConfig, String> {
    let env = |key: &str| std::env::var(key).ok();
    let dir = data_dir_now()?;
    let file = std::fs::read_to_string(dir.join("config.json")).ok();
    Ok(parse_config(dir, file.as_deref(), &env))
}

pub const INVALID_CONFIG: &str =
    "config.json is not valid JSON, so Nexo Dot left it as it is. Fix or remove it, then try again.";

/// The text of `config.json` with one key set and every other key kept. A file that is not a JSON
/// object is refused rather than replaced.
fn with_key(file: Option<&str>, key: &str, value: serde_json::Value) -> Result<String, String> {
    let mut json = match file {
        Some(text) => serde_json::from_str::<serde_json::Value>(text)
            .ok()
            .filter(serde_json::Value::is_object)
            .ok_or(INVALID_CONFIG)?,
        None => serde_json::json!({}),
    };
    json[key] = value;
    let text = serde_json::to_string_pretty(&json).map_err(|e| e.to_string())?;
    Ok(text + "\n")
}

/// The text of `config.json` with `shortcut` set and every other key kept.
pub fn with_shortcut(file: Option<&str>, shortcut: &str) -> Result<String, String> {
    with_key(file, "shortcut", shortcut.into())
}

/// The text of `config.json` with `memory` set and every other key kept (SW9).
pub fn with_memory(file: Option<&str>, memory: MemoryMode) -> Result<String, String> {
    with_key(file, "memory", memory.as_str().into())
}

fn save_key(path: &Path, key: &str, what: &str, value: serde_json::Value) -> Result<(), String> {
    let file = match std::fs::read_to_string(path) {
        Ok(text) => Some(text),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
        Err(error) => return Err(format!("Nexo Dot cannot read config.json ({error}), so the {what} was not saved.")),
    };
    let text = with_key(file.as_deref(), key, value)?;
    write_private(path, &text).map_err(|error| format!("Nexo Dot cannot save config.json ({error})."))
}

/// Saves the shortcut in `config.json` (S33.3): read, change one key, then write a private
/// temporary file and rename it over the old one, so a crash never leaves half a file.
pub fn save_shortcut(path: &Path, shortcut: &str) -> Result<(), String> {
    save_key(path, "shortcut", "shortcut", shortcut.into())
}

/// Saves the memory mode in `config.json` (SW9), the shortcut's way: one key changed, every other
/// key kept, written privately and renamed over the old file.
pub fn save_memory(path: &Path, memory: MemoryMode) -> Result<(), String> {
    save_key(path, "memory", "memory mode", memory.as_str().into())
}

fn write_private(path: &Path, text: &str) -> std::io::Result<()> {
    use std::io::Write;
    let dir = path.parent().unwrap_or(Path::new("."));
    std::fs::create_dir_all(dir)?;
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("config.json");
    let temp = dir.join(format!(".{name}.{}.tmp", std::process::id()));
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let written = options.open(&temp).and_then(|mut out| {
        // `mode` only applies to a new file; a leftover temporary file is made private too.
        #[cfg(unix)]
        std::fs::set_permissions(&temp, std::os::unix::fs::PermissionsExt::from_mode(0o600))?;
        out.write_all(text.as_bytes())?;
        out.sync_all()
    });
    let renamed = written.and_then(|()| std::fs::rename(&temp, path));
    if renamed.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    renamed
}

pub fn connection_info(port: u16, token: &str) -> ConnectionInfo {
    ConnectionInfo {
        url: format!("ws://127.0.0.1:{port}/ws"),
        token: token.to_string(),
        web_url: format!("http://127.0.0.1:{port}/#token={token}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env_of(pairs: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        move |key| pairs.iter().find(|(k, _)| *k == key).map(|(_, v)| v.to_string())
    }

    fn os_env_of(pairs: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<OsString> {
        move |key| env_of(pairs)(key).map(Into::into)
    }

    fn dir() -> PathBuf {
        PathBuf::from("/data")
    }

    #[test]
    fn the_portable_data_dir_sits_beside_the_executable() {
        let exe = Path::new(r"D:\Nexo\apps\dot").join("nexo-dot.exe");
        assert_eq!(portable_data_dir(&exe, None), Path::new(r"D:\Nexo\apps\dot").join("datos"));
    }

    #[test]
    fn a_development_build_keeps_its_data_at_the_repo_root() {
        let exe = Path::new("/repo/apps/desktop/src-tauri/target/debug/nexo-dot");
        assert_eq!(portable_data_dir(exe, Some(Path::new("/repo"))), PathBuf::from("/repo/datos"));
        // This very build is one: its repo is three folders above the crate.
        let repo = dev_repo().expect("tests are debug builds");
        assert!(repo.join("pnpm-workspace.yaml").is_file(), "{}", repo.display());
    }

    #[test]
    fn the_data_dir_is_the_portable_one_unless_the_environment_names_another() {
        use crate::platform::Os;
        let portable = PathBuf::from("/app/datos");
        let resolve = |os, pairs: &'static [(&'static str, &'static str)]| resolve_data_dir(os, os_env_of(pairs), &portable);
        // No home is needed at all: the W22 bug (a Windows GUI launch has no HOME) cannot recur.
        assert_eq!(resolve(Os::Windows, &[]), Ok(portable.clone()));
        assert_eq!(resolve(Os::Windows, &[("USERPROFILE", r"C:\Users\me")]), Ok(portable.clone()));
        assert_eq!(resolve(Os::Linux, &[("NEXO_DOT_DATA_DIR", "")]), Ok(portable.clone()));
        assert_eq!(resolve(Os::Windows, &[("NEXO_DOT_DATA_DIR", r"D:\dot")]), Ok(PathBuf::from(r"D:\dot")));
        assert_eq!(resolve(Os::Linux, &[("HOME", "/home/me"), ("NEXO_DOT_DATA_DIR", "~/dot")]), Ok(PathBuf::from("/home/me/dot")));
        // A `~` value still needs a home, and without one it is an error, never a relative path.
        assert_eq!(resolve(Os::Linux, &[("NEXO_DOT_DATA_DIR", "~/dot")]), Err(NO_HOME.to_string()));
    }

    #[test]
    fn the_legacy_data_dir_is_the_old_home_folder() {
        use crate::platform::Os;
        assert_eq!(
            legacy_data_dir(Os::Windows, os_env_of(&[("USERPROFILE", r"C:\Users\me")])),
            Some(Path::new(r"C:\Users\me").join(".nexo-dot"))
        );
        assert_eq!(legacy_data_dir(Os::Windows, os_env_of(&[])), None);
    }

    #[test]
    fn defaults_without_file() {
        let config = parse_config(dir(), None, env_of(&[]));
        assert_eq!(
            config,
            DesktopConfig { data_dir: dir(), port: DEFAULT_PORT, shortcut: default_shortcut().into(), memory: Ok(MemoryMode::DEFAULT) }
        );
    }

    #[test]
    fn reads_port_and_shortcut_from_file() {
        let config = parse_config(dir(), Some(r#"{ "port": 5000, "shortcut": "Cmd+Shift+K", "workspace": "~" }"#), env_of(&[]));
        assert_eq!(config.port, 5000);
        assert_eq!(config.shortcut, "Cmd+Shift+K");
    }

    #[test]
    fn memory_defaults_to_shared_and_reads_from_the_file() {
        assert_eq!(parse_config(dir(), None, env_of(&[])).memory, Ok(MemoryMode::Shared));
        let private = parse_config(dir(), Some(r#"{ "memory": "private" }"#), env_of(&[]));
        assert_eq!(private.memory, Ok(MemoryMode::Private));
        let shared = parse_config(dir(), Some(r#"{ "memory": "shared" }"#), env_of(&[]));
        assert_eq!(shared.memory, Ok(MemoryMode::Shared));
    }

    #[test]
    fn an_invalid_memory_value_is_an_error_and_never_shared() {
        // The app must still start, so the other keys resolve as usual; but `memory` is the
        // daemon's own error, not a mode: a typo in a privacy setting never reads as shared.
        let cases = [
            (r#"{ "memory": "privat" }"#, "privat"),
            (r#"{ "memory": "Private" }"#, "Private"),
            (r#"{ "memory": null }"#, "null"),
            (r#"{ "memory": 3 }"#, "3"),
            (r#"{ "memory": true }"#, "true"),
        ];
        for (file, shown) in cases {
            let config = parse_config(dir(), Some(file), env_of(&[("NEXO_DOT_PORT", "6000")]));
            assert_eq!(config.memory, Err(format!("Invalid memory in config.json: {shown}")), "{file}");
            assert_eq!(config.port, 6000, "{file}");
            assert_eq!(config.shortcut, default_shortcut(), "{file}");
        }
    }

    #[test]
    fn env_port_overrides_file() {
        let config = parse_config(dir(), Some(r#"{ "port": 5000 }"#), env_of(&[("NEXO_DOT_PORT", "6000")]));
        assert_eq!(config.port, 6000);
    }

    #[test]
    fn invalid_values_fall_back() {
        let config = parse_config(dir(), Some(r#"{ "port": 70000, "shortcut": 3 }"#), env_of(&[("NEXO_DOT_PORT", "abc")]));
        assert_eq!(config.port, DEFAULT_PORT);
        assert_eq!(config.shortcut, default_shortcut());
        let config = parse_config(dir(), Some(r#"{ "port": "5001", "shortcut": "  " }"#), env_of(&[]));
        assert_eq!(config.port, DEFAULT_PORT);
        assert_eq!(config.shortcut, default_shortcut());
    }

    #[test]
    fn corrupt_file_falls_back_to_defaults() {
        let config = parse_config(dir(), Some("{ not json"), env_of(&[]));
        assert_eq!(config.port, DEFAULT_PORT);
        let config = parse_config(dir(), Some("[1, 2]"), env_of(&[]));
        assert_eq!(config.shortcut, default_shortcut());
    }

    #[test]
    fn saving_a_shortcut_keeps_every_other_key() {
        let text = with_shortcut(Some(r#"{ "port": 5000, "shortcut": "Alt+Space", "workspace": "~", "extra": { "a": [1] } }"#), "Ctrl+Alt+K").unwrap();
        let json: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(json, serde_json::json!({ "port": 5000, "shortcut": "Ctrl+Alt+K", "workspace": "~", "extra": { "a": [1] } }));
        let json: serde_json::Value = serde_json::from_str(&with_shortcut(None, "F5").unwrap()).unwrap();
        assert_eq!(json, serde_json::json!({ "shortcut": "F5" }));
    }

    #[test]
    fn an_invalid_file_is_not_overwritten() {
        assert_eq!(with_shortcut(Some("{ not json"), "F5"), Err(INVALID_CONFIG.to_string()));
        assert_eq!(with_shortcut(Some("[1, 2]"), "F5"), Err(INVALID_CONFIG.to_string()));
    }

    #[test]
    fn parsing_is_unchanged_after_saving_a_shortcut() {
        // The file the app writes reads back like any hand-written one: port, shortcut, defaults.
        let text = with_shortcut(Some(r#"{ "port": 5000, "workspace": "~" }"#), "Shift+Super+K").unwrap();
        let config = parse_config(dir(), Some(&text), env_of(&[]));
        assert_eq!(
            config,
            DesktopConfig { data_dir: dir(), port: 5000, shortcut: "Shift+Super+K".into(), memory: Ok(MemoryMode::DEFAULT) }
        );
        let config = parse_config(dir(), Some(&text), env_of(&[("NEXO_DOT_PORT", "6000")]));
        assert_eq!(config.port, 6000);
        let text = with_shortcut(None, "F5").unwrap();
        assert_eq!(parse_config(dir(), Some(&text), env_of(&[])).port, DEFAULT_PORT);
    }

    #[test]
    fn saving_a_memory_mode_keeps_every_other_key() {
        let text = with_memory(
            Some(r#"{ "port": 5000, "shortcut": "Alt+Space", "memory": "shared", "extra": { "a": [1] } }"#),
            MemoryMode::Private,
        )
        .unwrap();
        let json: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "port": 5000, "shortcut": "Alt+Space", "memory": "private", "extra": { "a": [1] } })
        );
        let json: serde_json::Value = serde_json::from_str(&with_memory(None, MemoryMode::Private).unwrap()).unwrap();
        assert_eq!(json, serde_json::json!({ "memory": "private" }));
        // A file that is not an object is refused, exactly as the shortcut's writer refuses it.
        assert_eq!(with_memory(Some("{ not json"), MemoryMode::Private), Err(INVALID_CONFIG.to_string()));
        assert_eq!(with_memory(Some("[1, 2]"), MemoryMode::Private), Err(INVALID_CONFIG.to_string()));
    }

    #[test]
    fn saving_a_memory_mode_repairs_an_invalid_value() {
        let text = with_memory(Some(r#"{ "port": 5000, "memory": "Private" }"#), MemoryMode::Private).unwrap();
        let config = parse_config(dir(), Some(&text), env_of(&[]));
        assert_eq!(config.memory, Ok(MemoryMode::Private));
        assert_eq!(config.port, 5000);
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target/test-scratch/config").join(name);
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn saves_the_shortcut_privately_in_place() {
        let dir = scratch("save");
        let file = dir.join("config.json");
        std::fs::write(&file, r#"{ "port": 5000 }"#).unwrap();
        save_shortcut(&file, "Ctrl+Alt+K").unwrap();
        let json: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(json, serde_json::json!({ "port": 5000, "shortcut": "Ctrl+Alt+K" }));
        // Nothing else is left in the folder (the temporary file was renamed over the old one).
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        }
        // A missing file is created.
        let fresh = scratch("fresh").join("config.json");
        save_shortcut(&fresh, "F5").unwrap();
        assert_eq!(parse_config(dir.clone(), std::fs::read_to_string(&fresh).ok().as_deref(), env_of(&[])).shortcut, "F5");
    }

    #[test]
    fn saves_the_memory_mode_privately_in_place() {
        let dir = scratch("memory");
        let file = dir.join("config.json");
        std::fs::write(&file, r#"{ "port": 5000, "shortcut": "Alt+Space" }"#).unwrap();
        save_memory(&file, MemoryMode::Private).unwrap();
        let json: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        assert_eq!(json, serde_json::json!({ "port": 5000, "shortcut": "Alt+Space", "memory": "private" }));
        // Nothing else is left in the folder (the temporary file was renamed over the old one).
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600);
        }
        // The file the app wrote reads back as the private mode, with the other keys kept.
        let config = parse_config(dir.clone(), std::fs::read_to_string(&file).ok().as_deref(), env_of(&[]));
        assert_eq!(config.memory, Ok(MemoryMode::Private));
        assert_eq!(config.shortcut, "Alt+Space");
        // A missing file is created with just the key.
        let fresh = scratch("memory-fresh").join("config.json");
        save_memory(&fresh, MemoryMode::Private).unwrap();
        let json: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&fresh).unwrap()).unwrap();
        assert_eq!(json, serde_json::json!({ "memory": "private" }));
    }

    #[test]
    fn a_bad_file_is_reported_and_left_untouched() {
        let dir = scratch("bad");
        let file = dir.join("config.json");
        std::fs::write(&file, "{ not json").unwrap();
        assert_eq!(save_shortcut(&file, "F5"), Err(INVALID_CONFIG.to_string()));
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "{ not json");
        // A folder where the file should be cannot be read as one.
        let unreadable = scratch("unreadable").join("config.json");
        std::fs::create_dir_all(&unreadable).unwrap();
        let error = save_shortcut(&unreadable, "F5").unwrap_err();
        assert!(error.starts_with("Nexo Dot cannot read config.json"), "{error}");
        assert!(unreadable.is_dir());
    }

    #[test]
    fn connection_info_builds_ws_and_web_urls() {
        let info = connection_info(4317, "abc_-9");
        assert_eq!(info.url, "ws://127.0.0.1:4317/ws");
        assert_eq!(info.token, "abc_-9");
        assert_eq!(info.web_url, "http://127.0.0.1:4317/#token=abc_-9");
        let json = serde_json::to_value(&info).unwrap();
        assert_eq!(json["webUrl"], "http://127.0.0.1:4317/#token=abc_-9");
    }
}
