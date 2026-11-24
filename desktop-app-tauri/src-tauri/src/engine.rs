use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin};
use tokio::sync::{oneshot, Mutex};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn resolve_node_exe() -> PathBuf {
    if let Ok(env_node) = std::env::var("FAIRY_NODE_EXE") {
        let p = PathBuf::from(env_node.trim());
        if p.exists() {
            return p;
        }
    }
    #[cfg(windows)]
    {
        let std_path = PathBuf::from(r"C:\Program Files\nodejs\node.exe");
        if std_path.exists() {
            return std_path;
        }
        if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
            let p = PathBuf::from(local_app)
                .join("Programs")
                .join("nodejs")
                .join("node.exe");
            if p.exists() {
                return p;
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(home) = std::env::var("HOME") {
            let local_bin = PathBuf::from(home).join(".local").join("bin").join("node");
            if local_bin.exists() {
                return local_bin;
            }
        }
        for candidate in ["/opt/homebrew/bin/node", "/usr/local/bin/node"] {
            let p = PathBuf::from(candidate);
            if p.exists() {
                return p;
            }
        }
    }
    PathBuf::from("node")
}

type PendingRpcMap = Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>;

pub struct EngineHandle {
    app: AppHandle,
    repo_root: PathBuf,
    smoke_test: bool,
    stdin: Arc<Mutex<Option<ChildStdin>>>,
    child: Arc<Mutex<Option<Child>>>,
    pending: PendingRpcMap,
    next_id: AtomicU64,
    generation: AtomicU64,
    restarting: Arc<AtomicBool>,
    pub clipboard_watch: Arc<AtomicBool>,
}

impl EngineHandle {
    pub fn spawn(app: AppHandle, repo_root: &Path, smoke_test: bool) -> Arc<Self> {
        let handle = Arc::new(Self {
            app,
            repo_root: repo_root.to_path_buf(),
            smoke_test,
            stdin: Arc::new(Mutex::new(None)),
            child: Arc::new(Mutex::new(None)),
            pending: Arc::new(Mutex::new(HashMap::new())),
            next_id: AtomicU64::new(1),
            generation: AtomicU64::new(0),
            restarting: Arc::new(AtomicBool::new(false)),
            clipboard_watch: Arc::new(AtomicBool::new(false)),
        });

        let spawned = tauri::async_runtime::block_on(async { handle.launch_child_process() });
        if let Some((si, ch)) = spawned {
            if let Ok(mut g) = handle.stdin.try_lock() {
                *g = Some(si);
            }
            if let Ok(mut g) = handle.child.try_lock() {
                *g = Some(ch);
            }
        }

        handle
    }

    fn launch_child_process(self: &Arc<Self>) -> Option<(ChildStdin, Child)> {
        let gen = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        let engine_script = self.repo_root.join("desktop-app").join("fairy-engine.cjs");
        let node_exe = resolve_node_exe();

        let mut cmd = tokio::process::Command::new(&node_exe);
        cmd.arg(&engine_script)
            .current_dir(self.repo_root.join("desktop-app"))
            .env("FAIRY_RUST_CLIPBOARD", "1")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());

        if self.smoke_test {
            cmd.env("FAIRY_SMOKE_TEST", "1");
        }

        #[cfg(windows)]
        {
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(_) => return None,
        };

        let child_stdin = child.stdin.take()?;
        if let Some(so) = child.stdout.take() {
            let handle_clone = Arc::clone(self);
            tauri::async_runtime::spawn(async move {
                let mut lines = BufReader::new(so).lines();
                while let Ok(Some(line)) = lines.next_line().await {
                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let Ok(val) = serde_json::from_str::<Value>(trimmed) else {
                        continue;
                    };

                    if let Some(id) = val.get("id").and_then(|v| v.as_u64()) {
                        let tx = {
                            let mut map = handle_clone.pending.lock().await;
                            map.remove(&id)
                        };
                        if let Some(sender) = tx {
                            let ok = val.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
                            if ok {
                                let _ = sender.send(Ok(val.get("result").cloned().unwrap_or(Value::Null)));
                            } else {
                                let err = val
                                    .get("error")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("engine_error")
                                    .to_string();
                                let _ = sender.send(Err(err));
                            }
                        }
                        continue;
                    }

                    if let Some(ev) = val.get("event").and_then(|v| v.as_str()) {
                        let payload = val.get("payload").cloned().unwrap_or(Value::Null);
                        if ev == "engine:hot-restart" {
                            let handle_restart = Arc::clone(&handle_clone);
                            let p_clone = payload.clone();
                            tauri::async_runtime::spawn(async move {
                                handle_restart.restart_hot(p_clone).await;
                            });
                            continue;
                        }
                        if ev == "fairy:state" {
                            if let Some(cw) = payload
                                .pointer("/butler/preferences/clipboardWatch")
                                .and_then(|v| v.as_bool())
                            {
                                handle_clone.clipboard_watch.store(cw, Ordering::Relaxed);
                            }
                        }
                        if ev != "engine:ready" {
                            let _ = handle_clone.app.emit(ev, payload);
                        }
                    }
                }

                if handle_clone.generation.load(Ordering::SeqCst) == gen {
                    let mut map = handle_clone.pending.lock().await;
                    for (_, sender) in map.drain() {
                        let _ = sender.send(Err("engine_exited".to_string()));
                    }
                }
            });
        }

        Some((child_stdin, child))
    }

    pub async fn restart_hot(self: &Arc<Self>, payload: Value) {
        if self.smoke_test {
            return;
        }
        if self.restarting.swap(true, Ordering::SeqCst) {
            return;
        }

        // Send graceful shutdown to current engine stdin and detach it.
        {
            let mut stdin_guard = self.stdin.lock().await;
            if let Some(mut si) = stdin_guard.take() {
                let msg = format!("{}\n", json!({ "id": 0, "method": "shutdown", "params": {} }));
                let _ = si.write_all(msg.as_bytes()).await;
                let _ = si.flush().await;
            }
        }

        // Wait briefly for graceful port cleanup, then force-kill if still alive.
        let prev_child = {
            let mut child_guard = self.child.lock().await;
            child_guard.take()
        };
        if let Some(mut child) = prev_child {
            let wait_res = tokio::time::timeout(
                std::time::Duration::from_millis(700),
                child.wait(),
            )
            .await;
            if wait_res.is_err() {
                let _ = child.kill().await;
                let _ = child.wait().await;
            }
        }

        // Fail any inflight RPC calls before spawning replacement engine.
        {
            let mut map = self.pending.lock().await;
            for (_, sender) in map.drain() {
                let _ = sender.send(Err("engine_restarting".to_string()));
            }
        }

        // Allow OS a brief beat to release port 17432 before new Hub binds.
        tokio::time::sleep(std::time::Duration::from_millis(160)).await;
        if let Some((si, ch)) = self.launch_child_process() {
            {
                let mut stdin_guard = self.stdin.lock().await;
                *stdin_guard = Some(si);
            }
            {
                let mut child_guard = self.child.lock().await;
                *child_guard = Some(ch);
            }
        }

        let needs_ui_reload = payload
            .get("needsUiReload")
            .and_then(|v| v.as_bool())
            .unwrap_or(true);

        if needs_ui_reload {
            tokio::time::sleep(std::time::Duration::from_millis(350)).await;
            if let Some(win) = self.app.get_webview_window("main") {
                let _ = win.eval(
                    "window.location.replace(window.location.origin + '/?hot=1&v=' + Date.now());",
                );
            }
        }

        self.restarting.store(false, Ordering::SeqCst);
    }

    pub async fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        {
            let mut map = self.pending.lock().await;
            map.insert(id, tx);
        }

        let msg = format!("{}\n", json!({ "id": id, "method": method, "params": params }));
        let write_res = {
            let mut guard = self.stdin.lock().await;
            if let Some(si) = guard.as_mut() {
                if let Err(e) = si.write_all(msg.as_bytes()).await {
                    Err(e.to_string())
                } else {
                    si.flush().await.map_err(|e| e.to_string())
                }
            } else {
                Err("engine_unavailable".to_string())
            }
        };

        if let Err(err) = write_res {
            let mut map = self.pending.lock().await;
            map.remove(&id);
            return Err(err);
        }

        match tokio::time::timeout(std::time::Duration::from_secs(65), rx).await {
            Ok(Ok(res)) => res,
            Ok(Err(_)) => Err("engine_channel_closed".to_string()),
            Err(_) => {
                let mut map = self.pending.lock().await;
                map.remove(&id);
                Err("engine_timeout".to_string())
            }
        }
    }

    pub fn call_detached(&self, method: &'static str, params: Value) {
        let stdin = Arc::clone(&self.stdin);
        let msg = format!("{}\n", json!({ "method": method, "params": params }));
        tauri::async_runtime::spawn(async move {
            let mut guard = stdin.lock().await;
            if let Some(si) = guard.as_mut() {
                let _ = si.write_all(msg.as_bytes()).await;
                let _ = si.flush().await;
            }
        });
    }
}
