#!/bin/bash
cd "$(dirname "$0")" || exit 1

export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export PYTORCH_ENABLE_MPS_FALLBACK=1

TAURI_BIN="./desktop-app-tauri/src-tauri/target/release/fairy-desktop"
if [ ! -x "$TAURI_BIN" ]; then
  echo "Chua bien dich Tauri binary ($TAURI_BIN). Vui long chay cargo build --release truoc."
  read -r -p "Nhan Enter de dong..."
  exit 1
fi

FORCE_BOOT_FLAG=""
if [ "${1:-}" = "--boot" ] || [ "${1:-}" = "--force-boot" ]; then
  FORCE_BOOT_FLAG="--force-boot"
  EP_FILE="$HOME/.gemini/antigravity/plugin_data/fairy-zzz/desktop-endpoint.json"
  if [ -f "$EP_FILE" ] && command -v python3 >/dev/null 2>&1; then
    read -r EP_PORT EP_PID <<JSON
$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d.get("port",""), d.get("pid",""))' "$EP_FILE" 2>/dev/null || echo " ")
JSON
    if [ -n "$EP_PORT" ] && [ -n "$EP_PID" ] && kill -0 "$EP_PID" 2>/dev/null; then
      if curl -fsS -m 1.5 -X POST "http://127.0.0.1:${EP_PORT}/api/cmd" -H 'Content-Type: application/json' -d '{"cmd":"replay-boot"}' >/dev/null 2>&1; then
        echo "Fairy III H.D.D da bat man hinh Boot."
        exit 0
      fi
    fi
  fi
fi

FAIRY_REPO_ROOT="$(pwd)" nohup "$TAURI_BIN" $FORCE_BOOT_FLAG >/tmp/fairy-desktop.log 2>&1 </dev/null &
disown 2>/dev/null || true
echo "Fairy III H.D.D Desktop Overlay (Tauri Native) da khoi chay o che do nen."
