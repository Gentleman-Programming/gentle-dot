//! One-time move of the data older builds left outside Dot's folder (`~/.nexo-dot`, the Tauri
//! app-data folders) into the portable data dir (nexo-core `reglas/stack.md`, «Datos»).
//!
//! Safe by construction: the conversations are backed up first, everything is copied into a
//! staging folder, every copied file is compared byte for byte with its source, and only then is
//! it moved into place and the marker written. The old folders are never touched here; removing
//! them is a separate, approved cleanup. Any failure leaves the data dir as it was (staging is
//! discarded) and the app keeps working on whatever it had, so the next start tries again.

use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};

/// Written in the data dir once the migration is complete; its presence means "never again".
pub const MARKER: &str = ".migrado-v1";
/// Where the conversations are backed up before anything else happens.
pub const BACKUP: &str = "copia-migracion";
const STAGING: &str = ".migrando";
/// Prefix of the folder an empty earlier start in the data dir is moved to (kept, never deleted).
pub const ASIDE: &str = "apartado-antes-de-migrar-";
/// Per-process files of a daemon that ran on the old folder: meaningless anywhere else.
const SKIPPED: [&str; 3] = [".nexo-dot-daemon.lock", "daemon.pid", "daemon.owner"];

/// One folder to bring in: everything under `from` ends up under `<data dir>/<to>`.
#[derive(Debug, Clone)]
pub struct Source {
    pub from: PathBuf,
    pub to: PathBuf,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    AlreadyDone,
    NothingToMove,
    /// A daemon is still running on an old folder: copying now could miss what it writes next.
    OldDaemonRunning { folder: PathBuf, pid: u32 },
    Migrated { files: u64, bytes: u64 },
}

/// Runs the migration. `backup` names items (files or folders) to copy into `<data>/copia-migracion`
/// first; `alive` says whether a pid is a running process.
pub fn migrate(data: &Path, sources: &[Source], backup: &[PathBuf], alive: impl Fn(u32) -> bool) -> Result<Outcome, String> {
    if data.join(MARKER).exists() {
        return Ok(Outcome::AlreadyDone);
    }
    let present: Vec<&Source> = sources.iter().filter(|source| source.from.is_dir()).collect();
    for source in &present {
        if let Some(pid) = daemon_pid(&source.from).filter(|pid| alive(*pid)) {
            return Ok(Outcome::OldDaemonRunning { folder: source.from.clone(), pid });
        }
    }
    fs::create_dir_all(data).map_err(|e| failed("create", data, e))?;
    if present.is_empty() {
        write_marker(data, "nada que migrar")?;
        return Ok(Outcome::NothingToMove);
    }
    // Entry by entry, so files already in the data dir (the launcher's log) can stay.
    let mut conflicts = Vec::new();
    for source in &present {
        for name in entries(&source.from)? {
            let target = data.join(&source.to).join(&name);
            if target.exists() {
                conflicts.push((target, source.from.clone()));
            }
        }
    }
    if !conflicts.is_empty() {
        if holds_conversations(data) {
            let (target, from) = &conflicts[0];
            return Err(format!(
                "{} ya existe y la carpeta nueva ya tiene conversaciones; no se migra {} para no mezclar datos",
                target.display(),
                from.display()
            ));
        }
        // A start on the new folder before the migration ran: nothing of the user's. Set it aside
        // (never deleted) so the old data can come in.
        let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let aside = data.join(format!("{ASIDE}{stamp}"));
        for (target, _) in &conflicts {
            let relative = target.strip_prefix(data).map_err(|_| format!("{} fuera de {}", target.display(), data.display()))?;
            let to = aside.join(relative);
            if let Some(parent) = to.parent() {
                fs::create_dir_all(parent).map_err(|e| failed("create", parent, e))?;
            }
            fs::rename(target, &to).map_err(|e| failed("set aside", target, e))?;
        }
    }

    let backup_dir = data.join(BACKUP);
    for item in backup.iter().filter(|item| item.exists()) {
        let name = item.file_name().ok_or_else(|| format!("{} no tiene nombre", item.display()))?;
        let to = backup_dir.join(name);
        if !to.exists() {
            copy_tree(item, &to)?;
        }
        verify_tree(item, &to)?;
    }

    let staging = data.join(STAGING);
    if staging.exists() {
        fs::remove_dir_all(&staging).map_err(|e| failed("remove", &staging, e))?;
    }
    let result = stage_and_verify(&present, &staging);
    let (files, bytes) = match result {
        Ok(counts) => counts,
        Err(error) => {
            let _ = fs::remove_dir_all(&staging);
            return Err(error);
        }
    };
    for source in &present {
        let target = data.join(&source.to);
        fs::create_dir_all(&target).map_err(|e| failed("create", &target, e))?;
        for name in entries(&source.from)? {
            let staged = staging.join(&source.to).join(&name);
            fs::rename(&staged, target.join(&name)).map_err(|e| failed("move", &staged, e))?;
        }
    }
    let _ = fs::remove_dir_all(&staging);
    let from: Vec<String> = present.iter().map(|s| s.from.display().to_string()).collect();
    write_marker(data, &format!("{files} archivos, {bytes} bytes, desde:\n{}", from.join("\n")))?;
    Ok(Outcome::Migrated { files, bytes })
}

fn stage_and_verify(present: &[&Source], staging: &Path) -> Result<(u64, u64), String> {
    let mut totals = (0, 0);
    for source in present {
        let to = staging.join(&source.to);
        copy_tree(&source.from, &to)?;
        let (files, bytes) = verify_tree(&source.from, &to)?;
        totals.0 += files;
        totals.1 += bytes;
    }
    Ok(totals)
}

/// The pid in an old folder's daemon claim (`nexo-dot-daemon <pid>`), if there is one.
fn daemon_pid(folder: &Path) -> Option<u32> {
    let text = fs::read_to_string(folder.join(SKIPPED[0])).ok()?;
    text.trim().strip_prefix("nexo-dot-daemon")?.trim().parse().ok()
}

fn skipped(path: &Path) -> bool {
    path.file_name().and_then(|n| n.to_str()).is_some_and(|name| SKIPPED.contains(&name))
}

/// Whether the data dir already holds a conversation (live or deleted) of its own.
fn holds_conversations(data: &Path) -> bool {
    ["sessions", "deleted-conversations"].iter().any(|folder| {
        fs::read_dir(data.join(folder)).is_ok_and(|entries| entries.flatten().next().is_some())
    })
}

/// The names directly in a folder, but the skipped ones.
fn entries(folder: &Path) -> Result<Vec<std::ffi::OsString>, String> {
    let mut names = Vec::new();
    for entry in fs::read_dir(folder).map_err(|e| failed("list", folder, e))? {
        let entry = entry.map_err(|e| failed("list", folder, e))?;
        if !skipped(&entry.path()) {
            names.push(entry.file_name());
        }
    }
    Ok(names)
}

fn failed(what: &str, path: &Path, error: io::Error) -> String {
    format!("migración: no se pudo {what} {}: {error}", path.display())
}

fn write_marker(data: &Path, text: &str) -> Result<(), String> {
    let path = data.join(MARKER);
    fs::write(&path, format!("Datos migrados a la carpeta portable de Nexo Dot.\n{text}\n")).map_err(|e| failed("write", &path, e))
}

/// Copies a file or folder; links are not followed (and the old folders hold none).
fn copy_tree(from: &Path, to: &Path) -> Result<(), String> {
    let meta = fs::symlink_metadata(from).map_err(|e| failed("read", from, e))?;
    if meta.is_dir() {
        fs::create_dir_all(to).map_err(|e| failed("create", to, e))?;
        for entry in fs::read_dir(from).map_err(|e| failed("list", from, e))? {
            let entry = entry.map_err(|e| failed("list", from, e))?;
            let path = entry.path();
            if !skipped(&path) {
                copy_tree(&path, &to.join(entry.file_name()))?;
            }
        }
    } else if meta.is_file() {
        if let Some(parent) = to.parent() {
            fs::create_dir_all(parent).map_err(|e| failed("create", parent, e))?;
        }
        fs::copy(from, to).map_err(|e| failed("copy", from, e))?;
    }
    Ok(())
}

/// Every file under `from` (but the skipped ones) is under `to` with the same bytes.
fn verify_tree(from: &Path, to: &Path) -> Result<(u64, u64), String> {
    let meta = fs::symlink_metadata(from).map_err(|e| failed("read", from, e))?;
    if meta.is_dir() {
        let mut totals = (0, 0);
        for entry in fs::read_dir(from).map_err(|e| failed("list", from, e))? {
            let entry = entry.map_err(|e| failed("list", from, e))?;
            if !skipped(&entry.path()) {
                let (files, bytes) = verify_tree(&entry.path(), &to.join(entry.file_name()))?;
                totals.0 += files;
                totals.1 += bytes;
            }
        }
        return Ok(totals);
    }
    if !meta.is_file() {
        return Ok((0, 0));
    }
    if !same_bytes(from, to)? {
        return Err(format!("migración: la copia de {} no coincide con el original", from.display()));
    }
    Ok((1, meta.len()))
}

fn same_bytes(a: &Path, b: &Path) -> Result<bool, String> {
    let mut left = fs::File::open(a).map_err(|e| failed("open", a, e))?;
    let Ok(mut right) = fs::File::open(b) else { return Ok(false) };
    let (mut x, mut y) = (vec![0u8; 1 << 16], vec![0u8; 1 << 16]);
    loop {
        let n = read_full(&mut left, &mut x).map_err(|e| failed("read", a, e))?;
        let m = read_full(&mut right, &mut y).map_err(|e| failed("read", b, e))?;
        if n != m || x[..n] != y[..m] {
            return Ok(false);
        }
        if n == 0 {
            return Ok(true);
        }
    }
}

fn read_full(file: &mut fs::File, buffer: &mut [u8]) -> io::Result<usize> {
    let mut filled = 0;
    while filled < buffer.len() {
        match file.read(&mut buffer[filled..])? {
            0 => break,
            n => filled += n,
        }
    }
    Ok(filled)
}

/// Whether a process with this pid is running.
pub fn process_alive(pid: u32) -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::Foundation::{CloseHandle, STILL_ACTIVE};
        use windows_sys::Win32::System::Threading::{GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
        // SAFETY: plain Win32 calls on a handle this function owns and closes.
        unsafe {
            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if handle.is_null() {
                return false;
            }
            let mut code = 0u32;
            let ok = GetExitCodeProcess(handle, &mut code) != 0;
            CloseHandle(handle);
            ok && code == STILL_ACTIVE as u32
        }
    }
    #[cfg(unix)]
    {
        // SAFETY: signal 0 only checks that the pid exists.
        unsafe { libc::kill(pid as libc::pid_t, 0) == 0 }
    }
}

/// The folders this machine's older builds used, for `migrate`.
pub fn legacy_sources(legacy_home: Option<PathBuf>, roaming: Option<PathBuf>, local: Option<PathBuf>) -> (Vec<Source>, Vec<PathBuf>) {
    let mut sources = Vec::new();
    let mut backup = Vec::new();
    if let Some(home) = legacy_home {
        for item in ["sessions", "deleted-conversations", "state.json", "identity.md", "config.json"] {
            backup.push(home.join(item));
        }
        // Everything in `~/.nexo-dot` lands directly in the data dir.
        sources.push(Source { from: home, to: PathBuf::new() });
    }
    if let Some(roaming) = roaming {
        sources.push(Source { from: roaming.join("models"), to: PathBuf::from("models") });
    }
    if let Some(local) = local {
        sources.push(Source { from: local.join("EBWebView"), to: Path::new("webview").join("EBWebView") });
    }
    (sources, backup)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Scratch(PathBuf);
    impl Scratch {
        fn new(name: &str) -> Self {
            let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
            let dir = std::env::temp_dir().join(format!("nexo-dot-migrate-{name}-{}-{nanos}", std::process::id()));
            fs::create_dir_all(&dir).unwrap();
            Scratch(dir)
        }
    }
    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn write(path: &Path, text: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }

    fn legacy(root: &Path) -> PathBuf {
        let home = root.join("home/.nexo-dot");
        write(&home.join("sessions/a.jsonl"), "conversación A");
        write(&home.join("deleted-conversations/b.jsonl"), "borrada B");
        write(&home.join("state.json"), "{}");
        write(&home.join("agent/auth.json"), "{\"k\":1}");
        write(&home.join("daemon.owner"), "pid");
        write(&home.join(".nexo-dot-daemon.lock"), "nexo-dot-daemon 4242");
        home
    }

    fn never(_: u32) -> bool {
        false
    }

    #[test]
    fn moves_everything_backs_up_conversations_and_marks_it_done() {
        let s = Scratch::new("all");
        let home = legacy(&s.0);
        write(&s.0.join("roaming/models/m.bin"), "modelo");
        let data = s.0.join("datos");
        let (sources, backup) = legacy_sources(Some(home.clone()), Some(s.0.join("roaming")), Some(s.0.join("local")));
        let outcome = migrate(&data, &sources, &backup, never).unwrap();
        assert!(matches!(outcome, Outcome::Migrated { files: 5, .. }), "{outcome:?}");
        assert_eq!(fs::read_to_string(data.join("sessions/a.jsonl")).unwrap(), "conversación A");
        assert_eq!(fs::read_to_string(data.join("agent/auth.json")).unwrap(), "{\"k\":1}");
        assert_eq!(fs::read_to_string(data.join("models/m.bin")).unwrap(), "modelo");
        assert_eq!(fs::read_to_string(data.join(BACKUP).join("sessions/a.jsonl")).unwrap(), "conversación A");
        assert_eq!(fs::read_to_string(data.join(BACKUP).join("deleted-conversations/b.jsonl")).unwrap(), "borrada B");
        assert!(!data.join("daemon.owner").exists() && !data.join(".nexo-dot-daemon.lock").exists());
        assert!(data.join(MARKER).is_file() && !data.join(STAGING).exists());
        // The old folder is left exactly as it was.
        assert_eq!(fs::read_to_string(home.join("sessions/a.jsonl")).unwrap(), "conversación A");
        assert!(home.join("daemon.owner").exists());
        // And it never runs twice.
        assert_eq!(migrate(&data, &sources, &backup, never), Ok(Outcome::AlreadyDone));
    }

    #[test]
    fn does_not_touch_anything_while_the_old_daemon_runs() {
        let s = Scratch::new("alive");
        let home = legacy(&s.0);
        let data = s.0.join("datos");
        let (sources, backup) = legacy_sources(Some(home.clone()), None, None);
        let outcome = migrate(&data, &sources, &backup, |pid| pid == 4242).unwrap();
        assert_eq!(outcome, Outcome::OldDaemonRunning { folder: home, pid: 4242 });
        assert!(!data.exists());
    }

    #[test]
    fn refuses_to_mix_with_data_already_in_place() {
        let s = Scratch::new("conflict");
        let home = legacy(&s.0);
        write(&s.0.join("roaming/models/m.bin"), "viejo");
        let data = s.0.join("datos");
        write(&data.join("models/m.bin"), "nuevo");
        write(&data.join("sessions/propia.jsonl"), "ya usada");
        let (sources, backup) = legacy_sources(Some(home), Some(s.0.join("roaming")), None);
        assert!(migrate(&data, &sources, &backup, never).unwrap_err().contains("ya tiene conversaciones"));
        assert_eq!(fs::read_to_string(data.join("models/m.bin")).unwrap(), "nuevo");
        assert!(!data.join(MARKER).exists() && !data.join("sessions/a.jsonl").exists());
    }

    #[test]
    fn an_empty_first_run_in_the_data_dir_is_set_aside_not_lost() {
        let s = Scratch::new("aside");
        let home = legacy(&s.0);
        let data = s.0.join("datos");
        // A start on the new folder before the migration existed: no conversation, default files.
        write(&data.join("agent/auth.json"), "{}");
        write(&data.join("state.json"), "nuevo");
        fs::create_dir_all(data.join("sessions")).unwrap();
        let (sources, backup) = legacy_sources(Some(home), None, None);
        assert!(matches!(migrate(&data, &sources, &backup, never), Ok(Outcome::Migrated { .. })));
        assert_eq!(fs::read_to_string(data.join("agent/auth.json")).unwrap(), "{\"k\":1}");
        assert_eq!(fs::read_to_string(data.join("sessions/a.jsonl")).unwrap(), "conversación A");
        let aside: Vec<_> = fs::read_dir(&data).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().starts_with(ASIDE)).collect();
        assert_eq!(aside.len(), 1);
        assert_eq!(fs::read_to_string(aside[0].path().join("agent/auth.json")).unwrap(), "{}");
        assert_eq!(fs::read_to_string(aside[0].path().join("state.json")).unwrap(), "nuevo");
    }

    #[test]
    fn keeps_files_already_in_the_data_dir_such_as_the_launch_log() {
        let s = Scratch::new("log");
        let home = legacy(&s.0);
        let data = s.0.join("datos");
        write(&data.join("nexo-dot-launch.log"), "log");
        let (sources, backup) = legacy_sources(Some(home), None, None);
        assert!(matches!(migrate(&data, &sources, &backup, never), Ok(Outcome::Migrated { .. })));
        assert_eq!(fs::read_to_string(data.join("nexo-dot-launch.log")).unwrap(), "log");
        assert!(data.join("state.json").is_file());
    }

    #[test]
    fn nothing_to_move_is_marked_too() {
        let s = Scratch::new("none");
        let data = s.0.join("datos");
        let (sources, backup) = legacy_sources(Some(s.0.join("missing")), None, None);
        assert_eq!(migrate(&data, &sources, &backup, never), Ok(Outcome::NothingToMove));
        assert!(data.join(MARKER).is_file());
    }

    #[test]
    fn a_copy_that_differs_is_caught() {
        let s = Scratch::new("verify");
        write(&s.0.join("a/x"), "uno");
        write(&s.0.join("b/x"), "dos");
        assert!(verify_tree(&s.0.join("a"), &s.0.join("b")).is_err());
        write(&s.0.join("c/x"), "uno");
        assert_eq!(verify_tree(&s.0.join("a"), &s.0.join("c")), Ok((1, 3)));
    }

    #[test]
    fn this_process_is_alive() {
        assert!(process_alive(std::process::id()));
    }
}
