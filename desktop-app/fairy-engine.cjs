/**
 * Electron-free background engine for Fairy III · H.D.D Desktop Overlay.
 * Communicates with the Tauri/Rust shell via NDJSON over stdin/stdout and
 * lazy-loads heavy child processes (VieNeu-TTS Python daemon, UIA PowerShell worker,
 * brain transcript scan) so cold boot finishes as fast as possible.
 */
const { execFile, execFileSync, spawn } = require('node:child_process');
const {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  statSync,
  watch,
  writeFileSync,
} = require('node:fs');
const { request: httpRequest } = require('node:http');
const { homedir, tmpdir } = require('node:os');
const { basename, dirname, extname, join, resolve } = require('node:path');
const readline = require('node:readline');
const { fileURLToPath } = require('node:url');
const {
  classifyForegroundApp,
  createButlerCore,
  createCompanionOrchestrator,
  createPeerPairToken,
  formatCompactTokens,
  getLocalDateKey,
  parseButlerCommand,
  pickDuoReaction,
} = require('./butler-core.cjs');
const {
  concatWavBuffers,
  computePeerStatusSig,
  createPeerActionHandler,
  createPeerSyncManager,
} = require('./peer-sync.cjs');

const IS_SMOKE_TEST = process.env.FAIRY_SMOKE_TEST === '1';
const IS_SELF_TEST = process.argv.includes('--self-test');
const IS_MAC = process.platform === 'darwin';
const IS_WIN = process.platform === 'win32';
const USE_RUST_CLIPBOARD = process.env.FAIRY_RUST_CLIPBOARD === '1';

const ROOT_DIR = __dirname;
const PLUGIN_ROOT = join(ROOT_DIR, '..', 'antigravity-plugin');
const APP_DATA_DIR = join(homedir(), '.gemini', 'antigravity');
const STATE_FILE = join(APP_DATA_DIR, 'plugin_data', 'fairy-zzz', 'state.json');
const SIDECAR_INFO_FILE = join(APP_DATA_DIR, 'plugin_data', 'fairy-zzz', 'sidecar.json');
const BRIDGE_INBOX_FILE = join(APP_DATA_DIR, 'plugin_data', 'fairy-zzz', 'bridge-inbox.json');
const SIDECAR_LOG_FILE = join(APP_DATA_DIR, 'sidecar_data', 'fairy-zzz', 'fairy-hud', 'logs', 'sidecar.log');
const BRAIN_DIR = join(APP_DATA_DIR, 'brain');
const VOICE_CHATS_DIR = join(APP_DATA_DIR, 'voice_chats');
const CONV_ID_RE = /^[0-9a-f-]{8,}$/i;
const VOICE_WORKER_SCRIPT = join(ROOT_DIR, '..', 'scripts', 'antigravity-voice-worker.ps1');
const TTS_DAEMON_SCRIPT = join(ROOT_DIR, '..', 'voice-lab', 'fairy_tts_daemon.py');

function resolveTtsPythonExe() {
  const envPy = String(process.env.FAIRY_PYTHON_EXE || '').trim();
  if (envPy && existsSync(envPy)) return envPy;
  const venvRoot = join(ROOT_DIR, '..', 'voice-lab', 'VieNeu-TTS', '.venv');
  const candidates = IS_WIN
    ? [join(venvRoot, 'Scripts', 'python.exe')]
    : [join(venvRoot, 'bin', 'python'), join(venvRoot, 'bin', 'python3')];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return candidates[0];
}

const TTS_PYTHON_EXE = resolveTtsPythonExe();

function emitEvent(event, payload) {
  if (IS_SELF_TEST) return;
  try {
    process.stdout.write(`${JSON.stringify({ event, payload })}\n`);
  } catch {
    // Ignore stdout write error during teardown.
  }
}

function readClipboardText(overrideText) {
  if (typeof overrideText === 'string') return overrideText;
  if (USE_RUST_CLIPBOARD) return '';
  if (IS_WIN) {
    try {
      return execFileSync(
        'powershell.exe',
        ['-NoProfile', '-Command', '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-Clipboard -Raw'],
        { encoding: 'utf-8', timeout: 1200, windowsHide: true }
      ).replace(/\r?\n$/, '');
    } catch {
      return '';
    }
  }
  if (IS_MAC) {
    try {
      return execFileSync('pbpaste', [], { encoding: 'utf-8', timeout: 1000 });
    } catch {
      return '';
    }
  }
  return '';
}

function openPathNative(targetPath) {
  return new Promise((resolve) => {
    if (!targetPath || !existsSync(targetPath)) {
      resolve('Đường dẫn không tồn tại');
      return;
    }
    try {
      if (IS_WIN) {
        const child = spawn('cmd.exe', ['/c', 'start', '', targetPath], {
          windowsHide: true,
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
      } else if (IS_MAC) {
        const child = spawn('open', [targetPath], { detached: true, stdio: 'ignore' });
        child.unref();
      } else {
        const child = spawn('xdg-open', [targetPath], { detached: true, stdio: 'ignore' });
        child.unref();
      }
      resolve('');
    } catch (err) {
      resolve(err?.message || 'open_failed');
    }
  });
}

function pickLocalFilesNative() {
  return new Promise((resolve) => {
    if (IS_WIN) {
      const psScript = [
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        'Add-Type -AssemblyName System.Windows.Forms',
        '$dlg = New-Object System.Windows.Forms.OpenFileDialog',
        '$dlg.Title = "Chon tep dua vao Kho Tep H.D.D"',
        '$dlg.Multiselect = $true',
        '$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }',
        'if ($dlg.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {',
        '  $dlg.FileNames | ForEach-Object { [Console]::Out.WriteLine($_) }',
        '}',
        '$owner.Dispose()',
      ].join('; ');
      execFile(
        'powershell.exe',
        ['-NoProfile', '-STA', '-Command', psScript],
        { encoding: 'utf8', timeout: 180_000, windowsHide: true },
        (err, stdout) => {
          if (err) {
            resolve([]);
            return;
          }
          resolve(
            String(stdout || '')
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter((p) => p && existsSync(p))
          );
        }
      );
      return;
    }
    if (IS_MAC) {
      const osa = 'set xs to choose file with prompt "Chon tep dua vao Kho Tep H.D.D" with multiple selections allowed\nset out to ""\nrepeat with x in xs\nset out to out & (POSIX path of x) & linefeed\nend repeat\nreturn out';
      execFile('osascript', ['-e', osa], { encoding: 'utf8', timeout: 180_000 }, (err, stdout) => {
        if (err) {
          resolve([]);
          return;
        }
        resolve(
          String(stdout || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter((p) => p && existsSync(p))
        );
      });
      return;
    }
    resolve([]);
  });
}

function parseClipboardJsonStdout(stdout) {
  const lines = String(stdout || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (lines[i].startsWith('{')) {
      try {
        return JSON.parse(lines[i]);
      } catch {
        // Continue trying previous line.
      }
    }
  }
  return null;
}

function readClipboardPayloadNative() {
  return new Promise((resolve) => {
    if (IS_WIN) {
      const psScript = [
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        'Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
        '$res = @{ kind = "empty" }',
        'if ([System.Windows.Forms.Clipboard]::ContainsFileDropList()) {',
        '  $files = @([System.Windows.Forms.Clipboard]::GetFileDropList() | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 8)',
        '  if ($files.Count -gt 0) { $res = @{ kind = "files"; paths = @($files) } }',
        '}',
        'if ($res.kind -eq "empty" -and [System.Windows.Forms.Clipboard]::ContainsImage()) {',
        '  $img = [System.Windows.Forms.Clipboard]::GetImage()',
        '  if ($img) {',
        '    $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("fairy-clip-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() + ".png")',
        '    $img.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)',
        '    $img.Dispose()',
        '    $res = @{ kind = "image-file"; path = $tmp; displayName = ("screenshot-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".png") }',
        '  }',
        '}',
        'if ($res.kind -eq "empty" -and [System.Windows.Forms.Clipboard]::ContainsText()) {',
        '  $txt = [System.Windows.Forms.Clipboard]::GetText([System.Windows.Forms.TextDataFormat]::UnicodeText)',
        '  $html = [System.Windows.Forms.Clipboard]::GetText([System.Windows.Forms.TextDataFormat]::Html)',
        '  if ($txt -or $html) { $res = @{ kind = "text"; text = [string]$txt; html = [string]$html } }',
        '}',
        '$res | ConvertTo-Json -Compress -Depth 4',
      ].join('; ');
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-STA', '-Command', psScript],
        { encoding: 'utf8', timeout: 5000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        (err, stdout) => {
          if (err) {
            resolve({ kind: 'empty' });
            return;
          }
          resolve(parseClipboardJsonStdout(stdout) || { kind: 'empty' });
        }
      );
      return;
    }
    if (IS_MAC) {
      const jxa = [
        'ObjC.import("AppKit");',
        'ObjC.import("Foundation");',
        'const pb = $.NSPasteboard.generalPasteboard;',
        'const fm = $.NSFileManager.defaultManager;',
        'let out = { kind: "empty" };',
        'try {',
        '  const urls = pb.readObjectsForClassesOptions($([$.NSURL]), $({ NSPasteboardURLReadingFileURLsOnlyKey: true }));',
        '  if (urls && urls.count > 0) {',
        '    const paths = [];',
        '    const n = Math.min(8, Number(urls.count));',
        '    for (let i = 0; i < n; i++) {',
        '      const u = urls.objectAtIndex(i);',
        '      const p = u && u.path ? ObjC.unwrap(u.path) : "";',
        '      if (p) {',
        '        const isDir = Ref();',
        '        if (fm.fileExistsAtPathIsDirectory(p, isDir) && !isDir[0]) paths.push(String(p));',
        '      }',
        '    }',
        '    if (paths.length > 0) out = { kind: "files", paths };',
        '  }',
        '} catch {}',
        'if (out.kind === "empty") {',
        '  try {',
        '    let png = pb.dataForType($.NSPasteboardTypePNG);',
        '    if (!png || Number(png.length) === 0) {',
        '      const tiff = pb.dataForType($.NSPasteboardTypeTIFF);',
        '      if (tiff && Number(tiff.length) > 0) {',
        '        const rep = $.NSBitmapImageRep.imageRepWithData(tiff);',
        '        if (rep) png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));',
        '      }',
        '    }',
        '    if (png && Number(png.length) > 0) {',
        '      const d = new Date();',
        '      const pad = (x) => String(x).padStart(2, "0");',
        '      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;',
        '      const tmp = ObjC.unwrap($.NSTemporaryDirectory()) + `fairy-clip-${Date.now()}.png`;',
        '      if (png.writeToFileAtomically(tmp, true)) {',
        '        out = { kind: "image-file", path: String(tmp), displayName: `screenshot-${stamp}.png` };',
        '      }',
        '    }',
        '  } catch {}',
        '}',
        'if (out.kind === "empty") {',
        '  try {',
        '    const s = pb.stringForType($.NSPasteboardTypeString);',
        '    const h = pb.stringForType($.NSPasteboardTypeHTML);',
        '    const text = s ? String(ObjC.unwrap(s) || "") : "";',
        '    const html = h ? String(ObjC.unwrap(h) || "") : "";',
        '    if (text || html) out = { kind: "text", text, html };',
        '  } catch {}',
        '}',
        'JSON.stringify(out);',
      ].join('\n');
      execFile(
        'osascript',
        ['-l', 'JavaScript', '-e', jxa],
        { encoding: 'utf8', timeout: 5000, maxBuffer: 4 * 1024 * 1024 },
        (err, stdout) => {
          if (err) {
            resolve({ kind: 'empty' });
            return;
          }
          resolve(parseClipboardJsonStdout(stdout) || { kind: 'empty' });
        }
      );
      return;
    }
    resolve({ kind: 'empty' });
  });
}

function openExternalNative(urlStr) {
  return new Promise((resolve, reject) => {
    try {
      if (IS_WIN) {
        const child = spawn('cmd.exe', ['/c', 'start', '', urlStr], {
          windowsHide: true,
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
      } else if (IS_MAC) {
        const child = spawn('open', [urlStr], { detached: true, stdio: 'ignore' });
        child.unref();
      } else {
        const child = spawn('xdg-open', [urlStr], { detached: true, stdio: 'ignore' });
        child.unref();
      }
      resolve();
    } catch (err) {
      reject(err);
    }
  });
}

function protocolUrlToControlCmd(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    const route = `${u.hostname || ''}${u.pathname || ''}`.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!route || route === 'boot' || route === 'start') return 'replay-boot';
    if (route === 'greet') return 'replay-greet';
    if (route === 'briefing' || route === 'report') return 'briefing-now';
    if (route === 'instant' || route === 'butler') return 'open-instant';
    if (route === 'toggle' || route === 'bubble') return 'toggle-bubble';
    if (route === 'read-clipboard' || route === 'clipboard') return 'read-clipboard';
    if (route === 'recall' || route === 'summon') return 'peer-recall';
    if (route === 'sync' || route === 'update') return 'peer-code-sync';
    if (route === 'settings') return 'open-settings';
  } catch {
    // Ignore invalid URL.
  }
  return '';
}

let stateWatcher = null;
let voiceWatcher = null;
let transcriptWatcher = null;
let watchedTranscriptDir = '';
let lastObservedTranscriptDir = '';
let pollTimer = null;
let lastStateKey = '';
let latestHookEntry = null;
let liveUiaSubtitle = null;
let uiaPollTimer = null;
let uiaPollInFlight = false;
let uiaCommittedText = '';
let uiaSubSeq = 0;
const uiaSeenNorms = new Set();

const butler = createButlerCore({ appDataDir: APP_DATA_DIR, brainDir: BRAIN_DIR });
const companion = createCompanionOrchestrator({
  butler,
  isTtsEnabled: () => ttsEnabled && !IS_SMOKE_TEST && !IS_SELF_TEST,
  enqueueSpeech: (txt, opts) => enqueueFairySpeech(txt, opts).catch(() => {}),
  emitButlerEvent: (evt) => emitEvent('fairy:butler-event', evt),
  pushState: () => pushStateToRenderer(),
  executeHybridAction: (req) => executeHybridAction(req),
  injectToAntigravityChat: (payload) => injectToAntigravityChat(payload),
});

async function synthesizeWavBufferForPeer(body = {}) {
  const text = String(body?.text || '').trim();
  if (!text) return { ok: false, error: 'empty_text' };
  const persona = body?.persona === 'youkai' ? 'youkai' : 'fairy';
  const maxChars = Math.max(120, Math.min(360, Number(body?.maxChars) || 240));
  const maxClauses = Math.max(1, Math.min(2, Number(body?.maxClauses) || 2));
  const res = await runTtsSynthesis(text, null, 35_000, persona, { maxChars, maxClauses });
  if (!res || !res.ok) return { ok: false, error: res?.error || 'tts_failed' };
  const files = Array.isArray(res.chunks) && res.chunks.length ? res.chunks : (res.out ? [res.out] : []);
  const wavBuffer = concatWavBuffers(files);
  if (!wavBuffer) return { ok: false, error: 'wav_read_failed' };
  return { ok: true, wavBuffer, seedvc: Boolean(res.seedvc) };
}

async function handleRemoteDropFromPeer(payload = {}) {
  const incomingPaths = Array.isArray(payload?.paths) ? [...payload.paths] : [];
  if (payload?.fileBase64 && payload?.fileName) {
    try {
      const dropDir = join(tmpdir(), 'fairy-hdd-drops');
      mkdirSync(dropDir, { recursive: true });
      const safeBase = basename(String(payload.fileName)).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'peer.bin';
      const buf = Buffer.from(String(payload.fileBase64), 'base64');
      if (buf.length > 0 && buf.length <= 12 * 1024 * 1024) {
        const outPath = join(dropDir, `peer-${Date.now()}-${safeBase}`);
        writeFileSync(outPath, buf);
        incomingPaths.unshift(outPath);
      }
    } catch {}
  }
  const snap = readSnapshot();
  return companion.executeCompanionAction('drop-payload', {
    paths: incomingPaths,
    text: payload?.text || '',
    url: payload?.url || '',
    videoUrl: payload?.videoUrl || '',
    imageUrl: payload?.imageUrl || '',
    imageDataUrl: payload?.imageDataUrl || '',
    fromClipboard: Boolean(payload?.fromClipboard),
    persona: payload?.persona,
    autoSend: payload?.autoSend,
    target: payload?.target || 'chat',
  }, snap);
}

const peerSync = createPeerSyncManager({
  getConfig: () => butler.loadMemory().preferences?.peerSync || {},
  onUpdateConfig: (patch) => butler.updatePrefs({ peerSync: patch }),
  emitSpeak: (payload) => emitEvent('fairy:speak', payload),
  emitButlerEvent: (evt) => emitEvent('fairy:butler-event', evt),
  pushState: () => pushStateToRenderer(),
  voiceDir: join(PLUGIN_ROOT, 'assets', 'voice'),
  vaultDir: join(APP_DATA_DIR, 'plugin_data', 'fairy-zzz', 'vault'),
  downloadsDir: join(homedir(), 'Downloads'),
  repoRoot: (IS_SMOKE_TEST || IS_SELF_TEST) ? '' : resolve(ROOT_DIR, '..'),
  onCodeApplied: (res) => {
    if (IS_SMOKE_TEST || IS_SELF_TEST || !res?.ok || !res.applied?.length) return;
    if (res.needsEngineRestart) {
      setTimeout(() => {
        emitEvent('engine:hot-restart', {
          applied: res.applied,
          needsUiReload: true,
          needsNativeRebuild: Boolean(res.needsNativeRebuild),
        });
      }, 250);
    } else if (res.needsUiReload) {
      setTimeout(() => {
        emitEvent('fairy:cmd', 'reload-ui');
      }, 180);
    }
  },
  synthesizeWavForPeer: synthesizeWavBufferForPeer,
  handleRemoteDrop: handleRemoteDropFromPeer,
  onSyncDuoMode: (enabled) => {
    butler.updatePrefs({ duoMode: Boolean(enabled) });
    pushStateToRenderer();
  },
  onSplitDuoActivated: () => {
    if (!ttsEnabled || IS_SMOKE_TEST || IS_SELF_TEST) return;
    enqueueFairySpeech('Kích hoạt tách đôi Song AI. Fairy trực máy này, Youkai sang trấn giữ máy kia.', {
      persona: 'fairy',
      skipDuoReact: true,
    }).catch(() => {});
    enqueueFairySpeech('Hừm~ Youkai đã tiếp quản màn hình này rồi nhé, Master. Có chuyện gì cứ giao cho tôi.', {
      persona: 'youkai',
      skipDuoReact: true,
    }).catch(() => {});
  },
});

function resolveLocalDefaultPersona() {
  const pref = butler.loadMemory().preferences?.activePersona === 'youkai' ? 'youkai' : 'fairy';
  if (peerSync.isPersonaLocal(pref)) return pref;
  if (peerSync.isPersonaLocal('youkai')) return 'youkai';
  if (peerSync.isPersonaLocal('fairy')) return 'fairy';
  return pref;
}

const handlePeerAction = createPeerActionHandler({
  peerSync,
  butler,
  pushState: () => pushStateToRenderer(),
  createPeerPairToken,
  pickLocalFiles: pickLocalFilesNative,
  readClipboardPayload: readClipboardPayloadNative,
  openPathNative,
  openExternalNative,
  forwardDropToChat: (payload) => companion.executeCompanionAction('drop-payload', { ...payload, target: 'chat' }, readSnapshot()),
});
let cachedTokenUsage = null;
let lastTokenScanAt = 0;
let currentActiveApp = null;
let lastObservedAppAt = 0;
let lastAiWebTipAt = 0;
let lastUserActivityAt = Date.now();
let pomodoroState = { active: false, startedAt: 0, endsAt: 0, remainingSec: 0, durationMin: 25 };
let pomodoroTimer = null;
let activeAppTimer = null;
let alertTimer = null;
let clipboardTimer = null;
let lastSeenClipboardText = '';
let overlayPhase = 'boot';
let backgroundActivated = false;
let backgroundFallbackTimer = null;
let lazyTtsTimer = null;

function dispatchControlCommand(cmd) {
  const clean = String(cmd || '').trim();
  if (!clean || clean === 'ping') {
    return { ok: true, pong: true, pid: process.pid };
  }
  if (clean === 'read-clipboard') {
    executeButlerAction({ action: 'read-clipboard' })
      .then((res) => {
        if (res && res.ok) emitEvent('fairy:butler-event', res);
      })
      .catch(() => {});
    return { ok: true, executed: 'read-clipboard' };
  }
  if (clean === 'peer-recall') {
    executeButlerAction({ action: 'peer-recall', persona: 'both' })
      .then((res) => {
        if (res && !res.inTransit && !res.queued && (res.quip || res.chip || !res.ok)) {
          emitEvent('fairy:butler-event', res);
        }
      })
      .catch(() => {});
    return { ok: true, executed: 'peer-recall' };
  }
  if (clean === 'peer-code-sync') {
    executeButlerAction({ action: 'peer-code-sync', mode: 'auto' })
      .then((res) => {
        if (res && (res.quip || res.chip || !res.ok)) {
          emitEvent('fairy:butler-event', res);
        }
      })
      .catch(() => {});
    return { ok: true, executed: 'peer-code-sync' };
  }
  const allowedUiCmds = new Set([
    'replay-boot',
    'replay-greet',
    'toggle-bubble',
    'open-instant',
    'open-settings',
    'briefing-now',
    'reset-pos',
    'toggle-eye',
    'switch-persona',
  ]);
  if (!allowedUiCmds.has(clean)) {
    return { ok: false, error: 'unknown_cmd' };
  }
  emitEvent('fairy:cmd', clean);
  return { ok: true, dispatched: clean };
}

function handleHookPushPayload(parsed) {
  const entry = parsed?.entry && typeof parsed.entry === 'object' ? parsed.entry : parsed;
  const convId = String(parsed?.conversationId || entry?.conversationId || '').trim();
  if (convId && entry) {
    if (Array.isArray(entry.recentUserTexts)) {
      registerKnownUserSpeech(entry.recentUserTexts);
    }
    if (typeof entry.lastPromptPreview === 'string' && entry.lastPromptPreview.trim()) {
      registerKnownUserSpeech(entry.lastPromptPreview);
    }
    latestHookEntry = {
      ...entry,
      conversationId: convId,
      receivedAt: Date.now(),
      source: 'hook-ipc',
    };
    pushStateToRenderer();
  }
  return { ok: true };
}

function handleLocalCmdPayload(parsed) {
  if (parsed?.url) {
    const cmd = protocolUrlToControlCmd(parsed.url);
    if (!cmd) return { ok: false, error: 'unknown_protocol_route' };
    if (cmd === 'read-clipboard' && typeof parsed?.clipboardText === 'string') {
      executeButlerAction({ action: 'read-clipboard', clipboardText: parsed.clipboardText })
        .then((res) => {
          if (res && res.ok) emitEvent('fairy:butler-event', res);
        })
        .catch(() => {});
      return { ok: true, executed: 'read-clipboard' };
    }
    return dispatchControlCommand(cmd);
  }
  if (parsed?.cmd === 'read-clipboard' && typeof parsed?.clipboardText === 'string') {
    executeButlerAction({ action: 'read-clipboard', clipboardText: parsed.clipboardText })
      .then((res) => {
        if (res && res.ok) emitEvent('fairy:butler-event', res);
      })
      .catch(() => {});
    return { ok: true, executed: 'read-clipboard' };
  }
  return dispatchControlCommand(parsed?.cmd);
}

function computeEffectiveMood(entry, now) {
  if (!entry) return 'idle';
  const raw = String(entry.mood || 'idle');
  const updatedAt = Number(entry.updatedAt) || 0;
  const doneAt = Number(entry.doneAt) || updatedAt;

  if (raw === 'done' && now - doneAt > 4000) return 'idle';
  if (raw === 'boot' && now - updatedAt > 12000) return 'idle';
  if ((raw === 'thinking' || raw === 'working') && now - updatedAt > 180000) return 'idle';
  return raw;
}

const B_L = '(?:^|[\\s,.;:!?("“—-])';
const B_R = '(?=$|[\\s,.;:!?)”"-])';
const USER_SPEECH_FILTER_RE = new RegExp(
  '(\\?\\s*$|' +
  B_L + '(?:' +
    'giúp\\s+tôi|cho\\s+tôi|hộ\\s+tôi|của\\s+tôi|của\\s+mình|với\\s+tôi|ý\\s+tôi|làm\\s+tôi|khiến\\s+tôi|' +
    'nhưng\\s+mà|nếu\\s+mà|với\\s+cả|à\\s+trước|trước\\s+tôi|sao\\s+tôi|tại\\s+sao|vậy\\s+tức\\s+là|vậy\\s+hãy|vậy\\s+để\\s+tôi|sẵn\\s+tiện|' +
    'gửi\\s+bạn|gửi\\s+cho\\s+bạn|hãy\\s+kiểm\\s+tra|hãy\\s+hỏi\\s+tôi|hãy\\s+khởi\\s+động|trả\\s+lời\\s+(?:cho\\s+tôi|lại\\s+bằng)|tiến\\s+hành\\s+(?:kiểm\\s+tra|thật\\s+nhanh)|đăng\\s+ký\\s+hộ|xem\\s+trực\\s+tiếp\\s+trên|' +
    'cho\\s+thấy\\s+(?:fairy|ferry)|khá\\s+là\\s+ngắt|kiểu\\s+nó\\s+bị|kiểu\\s+này|những\\s+bước\\s+để\\s+triển\\s+khai|nhanh\\s+lên|nhanh\\s+nhanh|' +
    'chứ\\s+bạn|nhưng\\s+bạn|sao\\s+bạn|nếu\\s+bạn|thế\\s+bạn|vậy\\s+bạn|' +
    'tôi\\s+(?:muốn|thấy|cảm\\s+giác|nghĩ|chỉ\\s+hỏi|hỏi|đã\\s+chọn|đồng\\s+ý|pass|chưa\\s+thấy|vẫn\\s+(?:chưa|không|thấy)|đang\\s+(?:nghĩ|thử|test|thắc\\s+mắc|bị|xài|mở|dùng|bật|học|làm|chạy)|không\\s+(?:thấy|nghĩ|nghe|hiểu|muốn|thể\\s+(?:phân\\s+biệt|thấy|nghe|mở|chạy|vào|dùng))|có\\s+gửi|vừa\\s+gửi|chỉ\\s+cần|nhớ\\s+là|bảo\\s+là|cam\\s+kết|test\\s+thử|xác\\s+nhận|đưa\\s+đường\\s+dẫn|kiểm\\s+tra|nghe\\s+thấy|đã\\s+ứng\\s+dụng)|' +
    'chúng\\s+ta\\s+(?:chỉ\\s+chỉnh\\s+sửa|thống\\s+nhất|có\\s+thể)|bao\\s+giờ\\s+tôi\\s+bảo|' +
    '(?:^|[.!?…]\\s+|,\\s+)bạn\\s+(?:thử|hãy|làm|xóa|tìm|kiểm\\s+tra|đã\\s+tìm|đã\\s+có|tiến\\s+hành|update|chưa\\s+update|mở\\s+cho\\s+tôi|soạn|gộp|tách|sửa|chỉnh|cài|đẩy|viết|tạo|chạy|xem|xếp|điền|đăng\\s+ký|kết\\s+nối|nghĩ|biết|nào|có\\s+thể\\s+(?:kết\\s+nối|xếp|gộp|tách|sửa|làm|mở|xem|kiểm\\s+tra|dùng\\s+quyền|tạo|chạy|đẩy))|' +
    '(?:fairy|ferry|fairly|ferdi|ferrari)\\s+(?:nó|bị|dính|đang\\s+bị|chưa|còn|cũ|mới\\s+chỉ|vừa\\s+mới|nãy|thi\\s+thoảng|vẫn\\s+(?:bị|không|chưa|đang\\s+bị))|' +
    'dùng\\s+trực\\s+tiếp\\s+trên|cửa\\s+sổ\\s+tab|pop-?up\\s+xin\\s+quyền|bản\\s+backup\\s+đúng\\s+không|thêm\\s+cái|với\\s+cái|' +
    'được\\s+không|đúng\\s+không|phải\\s+không|có\\s+thể\\s+dùng\\s+cái\\s+này\\s+không|nhé|nhỉ|thì\\s+mới|học\\s+như\\s+thế\\s+nào|được\\s+chưa|xong\\s+chưa|thôi\\s+ạ' +
  ')' + B_R + ')',
  'i'
);
const MASTER_ADDRESS_RE = new RegExp(B_L + '(?:ngài|master)' + B_R, 'i');
const HARD_USER_RE = new RegExp(
  B_L + '(?:' +
    'cho\\s+tôi|giúp\\s+tôi|hộ\\s+tôi|của\\s+tôi|ý\\s+tôi|làm\\s+tôi\\s+không\\s+thể|chứ\\s+bạn|nhưng\\s+bạn|bạn\\s+soạn|bạn\\s+gộp|bạn\\s+xếp|' +
    '(?:fairy|ferry|fairly|ferdi)\\s+(?:dính|đang\\s+bị\\s+dính|thi\\s+thoảng\\s+bị)' +
  ')' + B_R,
  'i'
);
const AI_SPEECH_FILTER_RE = new RegExp(
  B_L + '(?:' +
    'ngài|master|ting~|khẳng\\s+định|đề\\s+xuất:|kiến\\s+nghị|cảnh\\s+báo:|ghi\\s+nhận\\s+dữ\\s+liệu|đính\\s+chính|tỷ\\s+lệ\\s+thành\\s+công|' +
    'tôi\\s+(?:sẽ|đang\\s+(?:kiểm\\s+tra|theo\\s+dõi|tra\\s+cứu|xử\\s+lý|rà\\s+soát|phân\\s+tích|xem\\s+xét|cập\\s+nhật|chuẩn\\s+bị|tổng\\s+hợp|tìm|chuyển|tự\\s+động|truy\\s+quét|đánh\\s+giá|duyệt|tối\\s+ưu|thiết\\s+lập|triển\\s+khai|khởi\\s+chạy|kiểm\\s+chứng)|đã\\s+(?:hiểu|ghi\\s+nhận|thấy|kết\\s+nối|cập\\s+nhật|kiểm\\s+tra|tìm\\s+thấy|tạo|đẩy|đổi|clone|xác\\s+nhận|đồng\\s+bộ|khắc\\s+phục|hoàn\\s+tất|kích\\s+hoạt|lưu|giữ)|xác\\s+nhận\\s+(?:chưa|không)|hiểu\\s+(?:rõ|sự\\s+bất\\s+tiện)|rất\\s+vui|ghi\\s+nhận|tìm\\s+thấy|không\\s+hỗ\\s+trợ|đề\\s+xuất|dự\\s+định|khuyến\\s+nghị|can\\s+thiệp|chỉ\\s+xóa|giữ\\s+(?:lại|mã|nguyên)|hạ\\s+cấp|chủ\\s+động|cần\\s+(?:kiểm\\s+tra|tìm\\s+kiếm|đính\\s+chính|hướng\\s+dẫn))|' +
    'fairy\\s+(?:sẽ|đã|đang\\s+đồng\\s+hành|khuyến\\s+nghị)|' +
    'để\\s+(?:tôi|fairy|giúp\\s+(?:bạn|ngài)|giấu|xử\\s+lý|đổi|ưu\\s+tiên|đảm\\s+bảo|bỏ|chặn|kiểm\\s+tra\\s+(?:các|lại|ngay|việc)|giải\\s+quyết|ghi\\s+đè|bảo\\s+vệ|thực\\s+hiện|đạt\\s+trình\\s+độ|nắm\\s+bắt|tối\\s+ưu|tích\\s+hợp|triển\\s+khai|chuyển\\s+sang|lưu\\s+trữ|ngài)|' +
    'chính\\s+xác,|chắc\\s+chắn\\s+rồi|đúng\\s+vậy,|chưa\\s+đâu,|ngắn\\s+gọn\\s+là|hoàn\\s+tất|hiện\\s+trạng|kết\\s+luận|tóm\\s+tắt|' +
    'hệ\\s+thống\\s+(?:đã|hiện|sẽ|này|h\\.?d\\.?d|vừa|chưa|đang)|luồng\\s+ipc|đường\\s+ống|quy\\s+trình\\s+này|tư\\s+duy\\s+hàng\\s+đầu|động\\s+cơ\\s+thực\\s+thi|hai\\s+bản\\s+nằm|đẩy\\s+lên\\s+nhánh|bản\\s+mới\\s+chạy|' +
    'việc\\s+(?:giữ|tạo|đổi|tra\\s+cứu|tắt\\s+tiếng|chuyển|đóng\\s+gói)|' +
    'toàn\\s+bộ\\s+(?:dự\\s+án|cấu\\s+hình|luồng|đường\\s+ống|mã\\s+nguồn|commit|nội\\s+dung|tệp)|' +
    'mọi\\s+(?:thứ|tính\\s+năng|chỉ\\s+số|thay\\s+đổi|dữ\\s+liệu|cấu\\s+hình)|' +
    'kho\\s+(?:cũ|mới|lưu\\s+trữ|tổng\\s+hợp)|bản\\s+(?:dự\\s+phòng|fork|public)|phương\\s+án\\s+(?:một|hai)|' +
    'smoke\\s+test|trên\\s+card|cơ\\s+chế|với\\s+cấu\\s+hình|bạn\\s+(?:hoàn\\s+toàn\\s+có\\s+thể|có\\s+thể\\s+sử\\s+dụng\\s+các\\s+công\\s+cụ)|không\\s+(?:thể\\s+can\\s+thiệp|phải\\s+lọc)|' +
    "i'll|tôi['’]ll|i\\s+will|let\\s+me|checking" +
  ')' + B_R,
  'i'
);

function normalizeSpeechKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const knownUserNorms = new Set();
function registerKnownUserSpeech(textOrList) {
  const arr = Array.isArray(textOrList) ? textOrList : [textOrList];
  for (const raw of arr) {
    const norm = normalizeSpeechKey(raw);
    if (!norm || norm.length < 4) continue;
    knownUserNorms.add(norm);
    if (knownUserNorms.size > 160) {
      const oldest = knownUserNorms.values().next().value;
      if (oldest !== undefined) knownUserNorms.delete(oldest);
    }
  }
}

function isKnownUserSpeech(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  if (MASTER_ADDRESS_RE.test(s) && !HARD_USER_RE.test(s)) return false;
  const norm = normalizeSpeechKey(s);
  if (!norm) return false;
  if (knownUserNorms.has(norm)) return true;
  if (norm.length >= 14) {
    for (const u of knownUserNorms) {
      if (u.length >= 14 && (u.includes(norm) || norm.includes(u))) return true;
    }
  }
  return false;
}

function isAssistantVoiceSubtitle(text) {
  const s = String(text || '').trim();
  if (!s || s.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length < 4) return false;
  if (isKnownUserSpeech(s)) return false;
  if (HARD_USER_RE.test(s)) return false;
  const hasMaster = MASTER_ADDRESS_RE.test(s);
  if (USER_SPEECH_FILTER_RE.test(s) && !hasMaster) return false;
  return AI_SPEECH_FILTER_RE.test(s);
}

const dialogueCache = new Map();
function stripSystemWrappers(raw) {
  return String(raw || '')
    .replace(/<CONTEXT_SUMMARY>[\s\S]*?<\/CONTEXT_SUMMARY>/gi, ' ')
    .replace(/<voice_instructions>[\s\S]*?<\/voice_instructions>/gi, ' ')
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, ' ');
}

function extractUserLinesFromUserContent(raw) {
  const s = stripSystemWrappers(raw);
  const blocks = Array.from(s.matchAll(/<talker_agent_context>([\s\S]*?)<\/talker_agent_context>/gi));
  const items = [];
  for (const block of blocks) {
    const body = block[1] || '';
    for (const hit of body.matchAll(/^\[[^\]]+\]\s*user:\s*"([^"]+)"/gm)) {
      const text = String(hit[1] || '').replace(/\s+/g, ' ').trim();
      if (text) items.push(text.slice(0, 340));
    }
  }
  return items;
}

function extractTalkerEntriesFromUserContent(raw) {
  const s = stripSystemWrappers(raw);
  const blocks = Array.from(s.matchAll(/<talker_agent_context>([\s\S]*?)<\/talker_agent_context>/gi));
  const items = [];
  for (const block of blocks) {
    const body = block[1] || '';
    for (const hit of body.matchAll(/^\[([^\]]+)\]\s*(talker|user):\s*"([^"]+)"/gm)) {
      const role = String(hit[2] || '').toLowerCase();
      const ts = String(hit[1] || '');
      const text = String(hit[3] || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      if (role === 'user') {
        if (items.length > 0) items[items.length - 1].endedByUser = true;
      } else if (role === 'talker') {
        items.push({ ts, text, endedByUser: false });
      }
    }
  }
  return items;
}

function readTailUtf8(filePath, maxBytes = 262144) {
  const st = statSync(filePath);
  const size = Number(st.size) || 0;
  if (size <= 0) return { text: '', mtimeMs: st.mtimeMs, size: 0 };
  const readLen = Math.min(maxBytes, size);
  const start = Math.max(0, size - readLen);
  const buf = Buffer.allocUnsafe(readLen);
  const fd = openSync(filePath, 'r');
  try {
    let offset = 0;
    while (offset < readLen) {
      const n = readSync(fd, buf, offset, readLen - offset, start + offset);
      if (n <= 0) break;
      offset += n;
    }
    return { text: buf.subarray(0, offset).toString('utf-8'), mtimeMs: st.mtimeMs, size };
  } finally {
    try { closeSync(fd); } catch {}
  }
}

function mergeLatestCompleteTalker(talkerListsNewestFirst) {
  const chrono = [];
  for (let i = talkerListsNewestFirst.length - 1; i >= 0; i -= 1) {
    chrono.push(...talkerListsNewestFirst[i]);
  }
  if (!chrono.length) return { liveTalkerTime: '', liveTalkerText: '', liveTalkerComplete: false };

  const END_RE = /[.!?…]["”']?\s*$/;
  const mergedItems = [];
  let accText = '';
  let accTs = '';
  let accFirstMs = 0;
  let accLastMs = 0;

  for (const item of chrono) {
    const t = String(item?.text || '').trim();
    if (!t) continue;
    const curMs = item.ts ? Date.parse(item.ts) || 0 : 0;
    if (accText && curMs > 0 && accLastMs > 0 && Math.abs(curMs - accLastMs) > 12_000) {
      mergedItems.push({
        ts: accTs,
        tsMs: accLastMs || accFirstMs,
        text: accText.replace(/-\s*$/, '').trim(),
        complete: true,
      });
      accText = '';
      accTs = '';
      accFirstMs = 0;
      accLastMs = 0;
    }
    if (!accText) {
      accText = t;
      accTs = item.ts || '';
      accFirstMs = curMs;
      accLastMs = curMs;
    } else {
      const noSpace = accText.trimEnd().endsWith('-');
      const cleanPrev = accText.replace(/-\s*$/, '').trim();
      accText = `${cleanPrev}${noSpace ? '' : ' '}${t}`.trim();
      if (curMs > 0) accLastMs = curMs;
    }
    if (END_RE.test(accText) || item.endedByUser) {
      mergedItems.push({
        ts: accTs || item.ts || '',
        tsMs: accLastMs || accFirstMs || curMs,
        text: accText.replace(/-\s*$/, '').trim(),
        complete: true,
      });
      accText = '';
      accTs = '';
      accFirstMs = 0;
      accLastMs = 0;
    }
  }

  if (accText) {
    mergedItems.push({
      ts: accTs,
      tsMs: accLastMs || accFirstMs,
      text: accText.replace(/-\s*$/, '').trim(),
      complete: false,
    });
  }
  if (!mergedItems.length) return { liveTalkerTime: '', liveTalkerText: '', liveTalkerComplete: false };

  // Chỉ ghép thêm lượt hoàn chỉnh kế cuối nếu cùng cụm thời gian <= 15 giây.
  if (mergedItems.length >= 2 && !mergedItems[mergedItems.length - 1].complete && mergedItems[mergedItems.length - 2].complete) {
    const prev = mergedItems[mergedItems.length - 2];
    const last = mergedItems[mergedItems.length - 1];
    const closeInTime = prev.tsMs > 0 && last.tsMs > 0 && Math.abs(last.tsMs - prev.tsMs) <= 15_000;
    if (closeInTime) {
      const combined = `${prev.text} ${last.text}`.trim();
      return {
        liveTalkerTime: last.ts || prev.ts,
        liveTalkerText: combined.slice(0, 680),
        liveTalkerComplete: false,
      };
    }
  }
  const chosen = mergedItems[mergedItems.length - 1];
  return {
    liveTalkerTime: chosen.ts,
    liveTalkerText: chosen.text.slice(0, 680),
    liveTalkerComplete: Boolean(chosen.complete),
  };
}

function cleanUserTranscriptText(raw) {
  const stripped = stripSystemWrappers(raw);
  const userLines = Array.from(stripped.matchAll(/^\[[^\]]+\]\s*user:\s*"([^"]+)"/gm))
    .map((m) => String(m[1] || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (userLines.length > 0) {
    return userLines[userLines.length - 1];
  }
  const s = stripped
    .replace(/<talker_agent_context>[\s\S]*?<\/talker_agent_context>/gi, ' ')
    .replace(/<\/?USER_REQUEST>/gi, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function extractRecentDialogueFromTranscript(transcriptPath, convId) {
  const candidates = [];
  if (transcriptPath && typeof transcriptPath === 'string') {
    if (/transcript_full\.jsonl$/i.test(transcriptPath)) {
      candidates.push(transcriptPath.replace(/transcript_full\.jsonl$/i, 'transcript.jsonl'));
    }
    candidates.push(transcriptPath);
  }
  if (convId && CONV_ID_RE.test(convId)) {
    candidates.push(join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl'));
  }

  for (const logPath of candidates) {
    try {
      if (!existsSync(logPath)) continue;
      const { text: tailText, mtimeMs, size } = readTailUtf8(logPath, 262144);
      lastObservedTranscriptDir = dirname(logPath);
      const cacheKey = `${mtimeMs}:${size}`;
      const cached = dialogueCache.get(logPath);
      if (cached && cached.key === cacheKey) return cached.data;

      const lines = tailText.split('\n').filter((l) => l.trim());
      let userText = '';
      let modelText = '';
      let modelRawText = '';
      let hasStepError = false;
      const recentTalkerLists = [];
      const recentUserTexts = [];
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        try {
          const item = JSON.parse(lines[i]);
          if (!modelText && item.type === 'PLANNER_RESPONSE' && typeof item.content === 'string' && item.content.trim()) {
            modelRawText = item.content.trim().slice(0, 900);
            modelText = item.content.replace(/\s+/g, ' ').trim().slice(0, 500);
          }
          if (item.type === 'USER_INPUT' && typeof item.content === 'string' && item.content.trim()) {
            const cleanU = cleanUserTranscriptText(item.content).slice(0, 500);
            if (!userText) userText = cleanU;
            if (recentUserTexts.length < 12) {
              if (cleanU) recentUserTexts.push(cleanU);
              for (const u of extractUserLinesFromUserContent(item.content)) {
                if (u && recentUserTexts.length < 12) recentUserTexts.push(u);
              }
            }
            if (recentTalkerLists.length < 4) {
              const entries = extractTalkerEntriesFromUserContent(item.content);
              if (entries.length) recentTalkerLists.push(entries);
            }
          }
          if (!hasStepError && i >= lines.length - 4 && item.status === 'ERROR') {
            hasStepError = true;
          }
          if (userText && modelText && recentTalkerLists.length >= 2) break;
        } catch {
          // Skip partial boundary line.
        }
      }
      registerKnownUserSpeech(recentUserTexts);
      const { liveTalkerText, liveTalkerTime, liveTalkerComplete } = mergeLatestCompleteTalker(recentTalkerLists);
      const data = { userText, modelText, modelRawText, liveTalkerText, liveTalkerTime, liveTalkerComplete, recentUserTexts, hasStepError, mtimeMs };
      dialogueCache.set(logPath, { key: cacheKey, data });
      return data;
    } catch {
      // Try next candidate.
    }
  }
  return { userText: '', modelText: '', modelRawText: '', liveTalkerText: '', liveTalkerTime: '', liveTalkerComplete: false, recentUserTexts: [], hasStepError: false, mtimeMs: 0 };
}

const SLEEP_RE = /(\b(đi ngủ|ngủ ngon|ngủ đây|good\s*night|ngủ thôi)\b|buồn ngủ|thức khuya quá)/i;
const ALERT_USER_RE = /(\b(lỗi|bug|crash|error|fail|failed|hỏng|ban|chặn|blocked|treo|đơ)\b|không thấy|không được|không mở|không chạy|cảnh báo|nguy hiểm|sự cố)/i;
const SMUG_RE = /(\b(giỏi|tuyệt|ngon|đỉnh|xịn|chuẩn|hoàn hảo|perfect|great|awesome|nice|amazing)\b|hay quá|tốt lắm|ok rồi|được rồi|cảm ơn|thanks|thank you|quá nhanh|quá đã|tuyệt vời)/i;
const COMFORT_RE = /(\b(mệt|buồn|chán|stress)\b|khó quá|căng thẳng|tâm sự|nói chuyện|lo sợ|lo lắng|an toàn không|yên tâm|thư giãn|fairy ơi|\bơi\b)/i;
const THINK_RE = /(\b(tại sao|phân tích|so sánh|giải thích|kiểm tra|review|đánh giá|kiến trúc)\b|như thế nào|làm sao|tìm cách|có thể làm)/i;

const VOICE_DONE_RE = /(hoàn thành|hoàn tất|đã xong|thành công)/i;
const VOICE_ALERT_RE = /(lỗi|bảo mật|xung đột|cảnh báo|không thể|chặn)/i;
const VOICE_COMFORT_RE = /(để giúp bạn|bạn vui lòng|bạn có đồng ý|hãy cho phép|bạn hãy)/i;

const voiceChatCache = new Map();
function parseVoiceChatFile(filePath, now = Date.now(), maxStaleMs = Infinity) {
  try {
    if (!filePath || !existsSync(filePath)) return null;
    const st = statSync(filePath);
    if (now - st.mtimeMs > maxStaleMs) return null;

    const cacheKey = `${st.mtimeMs}:${st.size}`;
    const hit = voiceChatCache.get(filePath);
    let parsed;
    if (hit && hit.key === cacheKey) {
      parsed = hit.parsed;
    } else {
      parsed = JSON.parse(readFileSync(filePath, 'utf-8'));
      voiceChatCache.set(filePath, { key: cacheKey, parsed });
    }

    const chats = Array.isArray(parsed?.chats) ? parsed.chats : [];
    const lastChat = chats.at(-1);
    if (!lastChat) return null;

    let lastVoiceLine = null;
    let lastUserVoiceTime = 0;
    let ownerChat = lastChat;
    const recentUserTexts = [];
    for (let c = chats.length - 1; c >= 0; c -= 1) {
      const chat = chats[c];
      const chatStartMs = chat?.startedAt ? Date.parse(chat.startedAt) || 0 : 0;
      const lines = Array.isArray(chat?.lines) ? chat.lines : [];
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        const item = lines[i];
        if (!item || typeof item.text !== 'string' || !item.text.trim()) continue;
        if (!lastVoiceLine && item.role === 'ROLE_VOICE') {
          lastVoiceLine = item;
          ownerChat = chat;
        } else if (item.role === 'ROLE_USER') {
          if (!lastUserVoiceTime) {
            lastUserVoiceTime = (item.time ? Date.parse(item.time) : 0) || chatStartMs || st.mtimeMs;
          }
          if (recentUserTexts.length < 16) {
            recentUserTexts.push(item.text.trim().slice(0, 340));
          }
        }
      }
      if (lastVoiceLine && lastUserVoiceTime && recentUserTexts.length >= 16) break;
    }
    registerKnownUserSpeech(recentUserTexts);

    const startedAtMs = lastChat.startedAt ? Date.parse(lastChat.startedAt) || 0 : 0;
    const stoppedAtMs = lastChat.stoppedAt ? Date.parse(lastChat.stoppedAt) || 0 : 0;
    const lastVoiceText = String(lastVoiceLine?.text || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    const ownerStartMs = ownerChat?.startedAt ? Date.parse(ownerChat.startedAt) || 0 : 0;
    const lastVoiceTime = (lastVoiceLine?.time ? Date.parse(lastVoiceLine.time) : 0) || ownerStartMs || startedAtMs || st.mtimeMs;
    const voiceSessionEnded = Boolean(stoppedAtMs > 0 && stoppedAtMs >= lastVoiceTime && now - stoppedAtMs > 4500);
    const isRunning = Boolean(startedAtMs > 0 && !stoppedAtMs && now - Math.max(startedAtMs, lastVoiceTime, st.mtimeMs) < 120000);
    const isRecentLine = Boolean(lastVoiceText) && lastVoiceTime > 0 && now - lastVoiceTime < 25000 && !voiceSessionEnded;

    const fileBase = String(filePath).split(/[\\/]/).pop() || '';
    const fileConvId = fileBase.endsWith('.json') ? fileBase.slice(0, -5) : '';

    return {
      voiceConvId: fileConvId,
      voiceActive: isRunning || isRecentLine,
      voiceSessionEnded,
      lastVoiceText,
      lastVoiceTime,
      lastUserVoiceTime,
      recentUserTexts,
      summary: String(lastChat.summary || '').trim(),
      mtimeMs: st.mtimeMs,
    };
  } catch {
    return null;
  }
}

function readLatestVoiceChatState(convId, now = Date.now()) {
  const MAX_VOICE_AGE_MS = 10 * 60 * 1000;
  try {
    if (!existsSync(VOICE_CHATS_DIR)) {
      return { voiceConvId: '', voiceActive: false, lastVoiceText: '', lastVoiceTime: 0, lastUserVoiceTime: 0 };
    }
    let exact = null;
    if (convId && CONV_ID_RE.test(convId)) {
      exact = parseVoiceChatFile(join(VOICE_CHATS_DIR, `${convId}.json`), now, MAX_VOICE_AGE_MS);
    }
    let best = exact;
    let bestStamp = exact ? Math.max(Number(exact.lastVoiceTime) || 0, Number(exact.mtimeMs) || 0) : 0;
    for (const file of readdirSync(VOICE_CHATS_DIR)) {
      if (!file.endsWith('.json')) continue;
      if (exact && file === `${convId}.json`) continue;
      const parsed = parseVoiceChatFile(join(VOICE_CHATS_DIR, file), now, MAX_VOICE_AGE_MS);
      if (!parsed) continue;
      const stamp = Math.max(Number(parsed.lastVoiceTime) || 0, Number(parsed.mtimeMs) || 0);
      if (!best || stamp > bestStamp + 500) {
        best = parsed;
        bestStamp = stamp;
      }
    }
    return best || { voiceConvId: '', voiceActive: false, lastVoiceText: '', lastVoiceTime: 0, lastUserVoiceTime: 0 };
  } catch {
    return { voiceConvId: '', voiceActive: false, lastVoiceText: '', lastVoiceTime: 0, lastUserVoiceTime: 0 };
  }
}

function analyzeDialogueContext({ entry = {}, userText = '', modelText = '', voiceChat = null, hasStepError = false, now = Date.now() }) {
  const baseMood = computeEffectiveMood(entry, now);
  const promptText = String(userText || entry.lastPromptPreview || '').trim();
  const replyText = String(modelText || '').trim();
  const updatedAt = Number(entry.updatedAt) || 0;
  const freshError = Boolean(entry.lastToolError) || entry.terminationReason === 'ERROR' || Boolean(hasStepError);
  const voiceText = String(voiceChat?.lastVoiceText || '').trim();
  const voiceFresh = Boolean(voiceChat?.voiceActive) || (Boolean(voiceText) && Number(voiceChat?.lastVoiceTime) > 0 && now - Number(voiceChat.lastVoiceTime) < 30000);

  let emotionMood = 'idle';
  let dialogueQuip = '';

  if (freshError && now - updatedAt < 30000) {
    emotionMood = 'alert';
    dialogueQuip = `— Cảnh báo: Vừa phát sinh sự cố ở ${entry.lastTool || 'tiến trình'}. Để tôi kiểm tra và xử lý ngay, Master.`;
  } else if (voiceFresh) {
    if (VOICE_DONE_RE.test(voiceText)) {
      emotionMood = 'smug';
    } else if (VOICE_ALERT_RE.test(voiceText)) {
      emotionMood = 'alert';
    } else if (VOICE_COMFORT_RE.test(voiceText) || voiceChat?.voiceActive) {
      emotionMood = 'comforting';
    }
    dialogueQuip = voiceText ? `🎙️ ${voiceText}` : '🎙️ Kênh thoại Antigravity đang mở. Tôi đang lắng nghe, Master.';
  } else if (SLEEP_RE.test(promptText)) {
    emotionMood = 'sleepy';
    dialogueQuip = 'Đã muộn rồi, Master nhớ nghỉ ngơi sớm. Chế độ trực đêm của Fairy sẽ giữ liên kết ở mức tiết kiệm điện.';
  } else if (ALERT_USER_RE.test(promptText)) {
    emotionMood = 'alert';
    dialogueQuip = '— Tôi đã ghi nhận vấn đề Master vừa nêu. Đang rà soát nguyên nhân và khoanh vùng lỗi ngay.';
  } else if (SMUG_RE.test(promptText)) {
    emotionMood = 'smug';
    dialogueQuip = '— Ting~ Chuyện nhỏ thôi, Master. Hiệu suất của hệ thống HDD thế hệ III vốn luôn vượt kỳ vọng mà.';
  } else if (COMFORT_RE.test(promptText)) {
    emotionMood = 'comforting';
    dialogueQuip = 'Đừng căng thẳng quá, Master. Ngài cứ nói chuyện hoặc giao việc tiếp — Fairy vẫn đang đồng hành cùng ngài đây.';
  } else if (THINK_RE.test(promptText)) {
    emotionMood = 'thinking';
    dialogueQuip = 'Đang đối chiếu dữ liệu và suy luận phương án tối ưu nhất cho Master.';
  } else if (replyText) {
    const replyHead = replyText.slice(0, 260);
    if (/(cảnh báo|nghiêm trọng|thất bại|bị chặn|blocked)/i.test(replyHead)) {
      emotionMood = 'alert';
      dialogueQuip = '— Lưu ý: Có điểm cần Master kiểm tra kỹ trong phản hồi vừa rồi.';
    } else if (/(nghỉ ngơi|đừng thức|giữ sức|yên tâm|nhẹ nhàng|đã qua nửa đêm)/i.test(replyHead)) {
      emotionMood = 'comforting';
      dialogueQuip = 'Mọi thứ vẫn trong tầm kiểm soát. Master nhớ giữ nhịp nghỉ hợp lý nhé.';
    } else if (Number(entry.toolCount) >= 3 && (baseMood === 'done' || entry.lastEvent === 'Stop')) {
      emotionMood = 'smug';
      dialogueQuip = `Hoàn tất gọn gàng ${entry.toolCount} thao tác công cụ — đúng chuẩn hệ thống HDD, thưa Master.`;
    } else if (/(hoàn tất|thành công|đã xong|sẵn sàng)/i.test(replyHead)) {
      emotionMood = 'done';
      dialogueQuip = '— Ting~ Kết quả đã sẵn sàng để Master duyệt qua.';
    }
  }

  if (!dialogueQuip) {
    if (baseMood === 'working') {
      dialogueQuip = entry.lastTool
        ? `Đang vận hành công cụ ${entry.lastTool} theo chỉ thị của ngài.`
        : 'Đang trực tiếp xử lý tác vụ cho Master.';
    } else if (baseMood === 'thinking') {
      dialogueQuip = 'Đang phân tích ngữ cảnh và lên phương án thực thi...';
    } else if (baseMood === 'done') {
      dialogueQuip = '— Ting~ Lượt xử lý vừa hoàn tất.';
    } else {
      const hour = new Date(now).getHours();
      if (hour >= 0 && hour < 5) {
        emotionMood = 'sleepy';
        dialogueQuip = 'Đã qua nửa đêm rồi, Master. Xong việc nhớ nghỉ ngơi sớm đấy nhé.';
      }
    }
  }

  const doneAt = Number(entry.doneAt) || updatedAt;
  let effectiveMood = baseMood;
  if (voiceFresh && (baseMood === 'idle' || baseMood === 'done')) {
    effectiveMood = emotionMood;
  } else if (baseMood === 'idle' && emotionMood !== 'idle' && now - Math.max(doneAt, updatedAt) < 35000) {
    effectiveMood = emotionMood;
  } else if (freshError && now - updatedAt < 15000) {
    effectiveMood = 'alert';
  }

  return {
    mood: effectiveMood,
    emotionMood,
    dialogueQuip,
    voiceActive: Boolean(voiceChat?.voiceActive),
  };
}

function readLatestTranscriptFallback() {
  try {
    if (!existsSync(BRAIN_DIR)) return null;
    let newest = null;
    for (const name of readdirSync(BRAIN_DIR)) {
      if (!CONV_ID_RE.test(name)) continue;
      const logPath = join(BRAIN_DIR, name, '.system_generated', 'logs', 'transcript.jsonl');
      try {
        const st = statSync(logPath);
        if (!newest || st.mtimeMs > newest.mtimeMs) {
          newest = { id: name, path: logPath, st };
        }
      } catch {
        // Ignore folders without transcript.
      }
    }
    if (!newest) return null;

    const { st, path: logPath, id: convId } = newest;
    const readSize = Math.min(16 * 1024, st.size);
    const start = Math.max(0, st.size - readSize);
    const buf = readFileSync(logPath);
    const lines = buf.subarray(start).toString('utf-8').split('\n').filter((l) => l.trim());
    let lastEntry = null;
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      try {
        lastEntry = JSON.parse(lines[i]);
        break;
      } catch {
        // Skip partial first line.
      }
    }
    const ageMs = Date.now() - st.mtimeMs;
    const isRunning = lastEntry && (lastEntry.status === 'RUNNING' || (lastEntry.type === 'PLANNER_RESPONSE' && Array.isArray(lastEntry.tool_calls) && lastEntry.tool_calls.length > 0));
    const mood = ageMs < 20000 && isRunning ? 'working' : 'idle';
    return {
      conversationId: convId,
      mood,
      rawMood: mood,
      lastEvent: 'TranscriptFallback',
      modelName: '',
      invocationCount: 0,
      toolCount: Number(lastEntry?.step_index) || 0,
      lastTool: Array.isArray(lastEntry?.tool_calls) && lastEntry.tool_calls.length ? String(lastEntry.tool_calls.at(-1)?.name || '') : '',
      lastToolError: lastEntry?.status === 'ERROR' ? 'Lỗi bước thực thi' : '',
      terminationReason: '',
      sessionStartedAt: st.birthtimeMs || st.mtimeMs,
      doneAt: 0,
      updatedAt: st.mtimeMs,
      source: 'transcript',
    };
  } catch {
    return null;
  }
}

function discoverSidecarEndpoint() {
  let info = null;
  let infoMtime = 0;
  try {
    if (existsSync(SIDECAR_INFO_FILE)) {
      infoMtime = statSync(SIDECAR_INFO_FILE).mtimeMs;
      const parsed = JSON.parse(readFileSync(SIDECAR_INFO_FILE, 'utf-8'));
      if (parsed && Number(parsed.port) > 0) {
        info = {
          port: Number(parsed.port),
          token: String(parsed.token || ''),
          workspaceUris: Array.isArray(parsed.workspaceUris) ? parsed.workspaceUris : [],
        };
      }
    }
  } catch {
    // Ignore malformed sidecar.json.
  }

  let logPort = 0;
  let logMtime = 0;
  try {
    if (existsSync(SIDECAR_LOG_FILE)) {
      logMtime = statSync(SIDECAR_LOG_FILE).mtimeMs;
      const text = readFileSync(SIDECAR_LOG_FILE, 'utf-8');
      const matches = Array.from(text.matchAll(/listening on 127\.0\.0\.1:(\d+)/g));
      if (matches.length > 0) {
        logPort = Number(matches[matches.length - 1][1]) || 0;
      }
    }
  } catch {
    // Ignore log read error.
  }

  if (info && (!logPort || infoMtime >= logMtime - 2000)) {
    return info;
  }
  if (logPort > 0) {
    return {
      port: logPort,
      token: info && info.port === logPort ? info.token : '',
      workspaceUris: info ? info.workspaceUris : [],
    };
  }
  return { port: 0, token: '', workspaceUris: [] };
}

const learnedPathSet = new Set();
const maybeLearnWorkspace = (raw) => {
  const k = String(raw || '').trim();
  if (!k || learnedPathSet.has(k)) return;
  learnedPathSet.add(k);
  if (butler.learnWorkspace(k)) butler.saveMemory();
};

function getEmptyTokenUsage(now = Date.now()) {
  const mem = butler.loadMemory();
  const budgetTokens = Math.max(100_000, Number(mem.preferences?.dailyTokenBudget) || 20_000_000);
  return {
    todayKey: getLocalDateKey(now),
    todayInput: 0,
    todayOutput: 0,
    todayCacheRead: 0,
    todayUncached: 0,
    todaySteps: 0,
    sessionInput: 0,
    sessionOutput: 0,
    sessionCacheRead: 0,
    sessionUncached: 0,
    sessionSteps: 0,
    budgetTokens,
    budgetPct: 0,
    powerStatus: 'nominal',
    billLabel: 'Đang nạp...',
    topModels: [],
    isLocalEstimateOnly: true,
  };
}

function getCachedTokenUsage(activeConvId = '', force = false) {
  const now = Date.now();
  // Trì hoãn quét toàn bộ thư mục brain lúc mới boot cho đến khi kích hoạt nền hoặc có yêu cầu trực tiếp.
  if (!force && !backgroundActivated) {
    return cachedTokenUsage || getEmptyTokenUsage(now);
  }
  if (force || !cachedTokenUsage || now - lastTokenScanAt >= 5000) {
    lastTokenScanAt = now;
    cachedTokenUsage = butler.scanAntigravityTokenUsage(activeConvId, now);
  }
  return cachedTokenUsage;
}

function buildButlerSnapshotField(activeConvId = '', forceTokenRefresh = false) {
  const tokenUsage = getCachedTokenUsage(activeConvId, forceTokenRefresh);
  const mem = butler.loadMemory();
  return {
    memoryFile: butler.memoryFile,
    tokenUsage,
    preferences: { ...mem.preferences },
    stats: { ...mem.stats },
    affinity: butler.getAffinitySnapshot(),
    pinnedNotes: [...(mem.pinnedNotes || [])],
    knownWorkspaces: [...(mem.knownWorkspaces || [])],
    activeApp: currentActiveApp,
    hardware: companion.getHardwareVitals(),
    pomodoro: { ...pomodoroState },
    peerSync: peerSync.getStatusSnapshot(),
  };
}

function readSnapshot() {
  const now = Date.now();
  let diskEntry = null;
  let store = { conversations: {} };

  try {
    if (existsSync(STATE_FILE)) {
      store = JSON.parse(readFileSync(STATE_FILE, 'utf-8'));
      const conversations = store?.conversations || {};
      const preferred = store?.latestConversationId && conversations[store.latestConversationId]
        ? conversations[store.latestConversationId]
        : Object.values(conversations).sort((a, b) => (Number(b?.updatedAt) || 0) - (Number(a?.updatedAt) || 0))[0];
      if (preferred) {
        diskEntry = { ...preferred, source: 'hook' };
      }
    }
  } catch {
    // Ignore transient file read error.
  }

  let entry = diskEntry;
  if (latestHookEntry && latestHookEntry.conversationId) {
    const ipcConv = latestHookEntry.conversationId;
    const diskForIpc = store?.conversations?.[ipcConv];
    const ipcTime = Number(latestHookEntry.updatedAt) || 0;
    const diskTime = Number(diskForIpc?.updatedAt || diskEntry?.updatedAt) || 0;
    if (!diskEntry || ipcTime >= diskTime) {
      entry = {
        ...(diskForIpc || {}),
        ...latestHookEntry,
        source: 'hook-ipc',
      };
    }
  }

  const recentConversations = Object.values(store?.conversations || {})
    .filter((c) => c && c.conversationId)
    .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, 8)
    .map((c) => ({
      id: String(c.conversationId),
      preview: String(c.lastPromptPreview || c.lastTool || c.conversationId).replace(/\s+/g, ' ').trim().slice(0, 48),
      mood: computeEffectiveMood(c, now),
      modelName: String(c.modelName || ''),
      updatedAt: Number(c.updatedAt) || 0,
      toolCount: Number(c.toolCount) || 0,
    }));

  const sidecarEndpoint = discoverSidecarEndpoint();
  const sidecarPort = sidecarEndpoint.port || 0;
  const hybridConnected = Boolean(sidecarPort > 0 || existsSync(STATE_FILE));
  if (backgroundActivated && Array.isArray(sidecarEndpoint.workspaceUris)) {
    sidecarEndpoint.workspaceUris.forEach(maybeLearnWorkspace);
  }

  if (!entry && backgroundActivated) {
    entry = readLatestTranscriptFallback();
  }

  const uiaOpen = Boolean(liveUiaSubtitle?.voiceOpen && now - (Number(liveUiaSubtitle?.lastSeenAt) || 0) < 5000);
  const uiaFreshText =
    liveUiaSubtitle && liveUiaSubtitle.text && now - (Number(liveUiaSubtitle.updatedAt) || 0) < 20000
      ? liveUiaSubtitle
      : null;

  if (!entry) {
    return {
      conversationId: uiaFreshText ? 'live-uia' : '',
      mood: uiaOpen ? 'comforting' : 'idle',
      emotionMood: uiaOpen ? 'comforting' : 'idle',
      dialogueQuip: uiaFreshText?.text ? `🎙️ ${uiaFreshText.text}` : '',
      lastReplySpeech: '',
      voiceActive: uiaOpen,
      voiceSessionEnded: false,
      lastVoiceText: '',
      lastVoiceTime: 0,
      lastUserVoiceTime: 0,
      liveTalkerText: uiaFreshText?.text || '',
      liveTalkerTime: uiaFreshText ? `uia:${uiaFreshText.seq}` : '',
      liveTalkerComplete: Boolean(uiaFreshText?.complete),
      hybridConnected,
      sidecarPort,
      workspaceUris: sidecarEndpoint.workspaceUris || [],
      recentConversations,
      butler: buildButlerSnapshotField('', false),
      lastPromptPreview: '',
      lastEvent: '',
      modelName: '',
      invocationCount: 0,
      toolCount: 0,
      lastTool: '',
      lastToolError: '',
      terminationReason: '',
      sessionStartedAt: 0,
      updatedAt: uiaFreshText?.updatedAt || 0,
      source: uiaFreshText ? 'uia-live' : 'none',
      serverTime: now,
    };
  }

  if (backgroundActivated && entry.cwd) maybeLearnWorkspace(entry.cwd);
  if (entry.mood === 'thinking' || entry.mood === 'working' || entry.lastEvent === 'Stop') {
    lastUserActivityAt = Math.max(lastUserActivityAt, Number(entry.updatedAt) || now);
  }

  const dialogue = backgroundActivated
    ? extractRecentDialogueFromTranscript(entry.transcriptPath, entry.conversationId)
    : { userText: '', modelText: '', modelRawText: '', liveTalkerText: '', liveTalkerTime: '', liveTalkerComplete: false, recentUserTexts: [], hasStepError: false, mtimeMs: 0 };
  const voiceChat = backgroundActivated
    ? readLatestVoiceChatState(entry.conversationId, now)
    : { voiceActive: false, lastVoiceText: '', lastVoiceTime: 0 };
  const vcFileEnded = Boolean(voiceChat.voiceSessionEnded);
  if (uiaOpen) {
    voiceChat.voiceActive = true;
  }

  const hookLiveTime = Number(entry.liveTalkerUpdatedAt) || 0;
  const hookLiveText = String(entry.liveTalkerText || '').trim();
  const useUia = Boolean(uiaFreshText && (!hookLiveText || uiaFreshText.updatedAt >= hookLiveTime));
  const useHookLive = Boolean(!useUia && hookLiveText && (!dialogue.liveTalkerText || hookLiveTime >= (dialogue.mtimeMs || 0) - 2000));

  const liveTalkerText = useUia
    ? uiaFreshText.text
    : useHookLive
      ? hookLiveText
      : (dialogue.liveTalkerText || '');
  const liveTalkerTime = useUia
    ? `uia:${uiaFreshText.seq}`
    : useHookLive
      ? (entry.liveTalkerTime || String(hookLiveTime))
      : (dialogue.liveTalkerTime || '');
  const liveTalkerComplete = useUia
    ? Boolean(uiaFreshText.complete)
    : useHookLive
      ? Boolean(entry.liveTalkerComplete)
      : Boolean(dialogue.liveTalkerComplete);

  const effectiveUserText = dialogue.userText || entry.lastPromptPreview || '';
  if (Array.isArray(entry.recentUserTexts)) {
    registerKnownUserSpeech(entry.recentUserTexts);
  }
  if (effectiveUserText) {
    registerKnownUserSpeech(effectiveUserText);
  }
  const hookAssistantText =
    entry.lastAssistantText && Number(entry.lastAssistantUpdatedAt || 0) >= (dialogue.mtimeMs || 0) - 2000
      ? String(entry.lastAssistantText)
      : '';
  const effectiveModelRaw = dialogue.modelRawText || dialogue.modelText || hookAssistantText || '';

  const analysis = analyzeDialogueContext({
    entry,
    userText: effectiveUserText,
    modelText: dialogue.modelText || hookAssistantText,
    voiceChat: uiaFreshText ? { ...voiceChat, lastVoiceText: uiaFreshText.text || voiceChat.lastVoiceText } : voiceChat,
    hasStepError: dialogue.hasStepError,
    now,
  });

  const forceTokenRefresh = backgroundActivated && entry.lastEvent === 'Stop' && now - (Number(entry.doneAt) || 0) < 1200;

  return {
    conversationId: entry.conversationId || '',
    voiceConvId: voiceChat.voiceConvId || entry.conversationId || '',
    mood: analysis.mood,
    emotionMood: analysis.emotionMood,
    dialogueQuip: analysis.dialogueQuip,
    lastReplySpeech: buildSpeechSummaryFromModel(effectiveModelRaw),
    voiceActive: Boolean(voiceChat.voiceActive || uiaOpen),
    voiceSessionEnded: Boolean(vcFileEnded && !uiaOpen),
    vcFileEnded,
    lastVoiceText: voiceChat.lastVoiceText || '',
    lastVoiceTime: Number(voiceChat.lastVoiceTime) || 0,
    lastUserVoiceTime: Number(voiceChat.lastUserVoiceTime) || 0,
    liveTalkerText,
    liveTalkerTime,
    liveTalkerComplete,
    hybridConnected,
    sidecarPort,
    workspaceUris: sidecarEndpoint.workspaceUris || [],
    recentConversations,
    butler: buildButlerSnapshotField(entry.conversationId || '', forceTokenRefresh),
    cwd: entry.cwd || '',
    lastPromptPreview: effectiveUserText,
    lastEvent: entry.lastEvent || '',
    modelName: entry.modelName || '',
    invocationCount: Number(entry.invocationCount) || 0,
    toolCount: Number(entry.toolCount) || 0,
    lastTool: entry.lastTool || '',
    lastToolError: entry.lastToolError || '',
    terminationReason: entry.terminationReason || '',
    sessionStartedAt: Number(entry.sessionStartedAt) || 0,
    doneAt: Number(entry.doneAt) || 0,
    updatedAt: Number(entry.updatedAt) || 0,
    source: entry.source || 'hook',
    serverTime: now,
  };
}

const SUMMARY_MAX_CHARS = 240;
const SUMMARY_MAX_SENTENCES = 2;

function isSpeechSummaryOnly() {
  return butler.loadMemory().preferences?.speechSummaryOnly !== false;
}

function trimAtClauseBoundary(str, maxLen) {
  const s = String(str || '').trim();
  const limit = Math.max(12, Number(maxLen) || SUMMARY_MAX_CHARS);
  if (!s || s.length <= limit) return s;
  const budget = Math.max(10, limit - 1);
  const head = s.slice(0, budget);
  const minCut = Math.max(30, Math.round(budget * 0.55));
  let cut = -1;
  for (const m of head.matchAll(/[,;—–:]\s+/g)) {
    if (m.index >= minCut) cut = m.index;
  }
  if (cut < minCut) {
    const lastSpace = head.lastIndexOf(' ');
    if (lastSpace >= minCut) cut = lastSpace;
  }
  const sliced = (cut >= minCut ? head.slice(0, cut) : head).replace(/[,;:\-—–\s]+$/, '').trim();
  if (!sliced) return s.slice(0, limit).trim();
  if (/[.!?…]$/.test(sliced)) return sliced.slice(0, limit);
  return `${sliced.slice(0, budget)}.`;
}

function buildSpeechSummaryFromModel(raw) {
  const txt = String(raw || '').replace(/```[\s\S]*?```/g, ' ').trim();
  if (!txt) return '';
  const summaryOnly = isSpeechSummaryOnly();
  const maxLen = summaryOnly ? SUMMARY_MAX_CHARS : 360;
  const maxSentences = summaryOnly ? SUMMARY_MAX_SENTENCES : 4;
  const lines = txt.split(/\r?\n/);
  const leadLines = [];
  const headingItems = [];
  let inLead = true;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (inLead && leadLines.length > 0) inLead = false;
      continue;
    }
    const isStruct = /^(?:#{1,6}\s+|\d+[.)]\s+|[-*•>]\s+|\||---+|===+|\*\*[^*]{2,60}:\*\*\s*$)/.test(trimmed);
    if (isStruct) {
      inLead = false;
      const h = trimmed.replace(/^#{1,6}\s*\d*[.)]?\s*/, '').replace(/^\d+[.)]\s*/, '');
      if (/^#{1,6}\s+/.test(line) && h) headingItems.push(h.replace(/[:*`]/g, '').trim());
      continue;
    }
    if (inLead) leadLines.push(trimmed);
  }
  if (leadLines.length) {
    const rawLead = leadLines.join(' ').trim();
    const leadSpeech = cleanTextForSpeech(rawLead, maxLen, { maxSentences });
    if (leadSpeech && leadSpeech.length >= 25) {
      if (rawLead.endsWith(':') && leadSpeech.length < 65 && headingItems.length) {
        return cleanTextForSpeech(`${leadSpeech.replace(/[:.]+$/, '')}: ${headingItems.slice(0, 3).join('; ')}.`, maxLen, { maxSentences });
      }
      return leadSpeech;
    }
  }
  if (headingItems.length) {
    return cleanTextForSpeech(`Tôi đã hoàn tất các hạng mục: ${headingItems.slice(0, 3).join('; ')}. Chi tiết ở khung chat, thưa Master.`, maxLen, { maxSentences });
  }
  return cleanTextForSpeech(txt, maxLen, { maxSentences });
}

function stripSpeechMarkdown(raw) {
  let s = String(raw || '');
  s = s.replace(/```[\s\S]*?```/g, ' ');
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  s = s.replace(/https?:\/\/\S+/gi, ' ');
  s = s.replace(/file:\/\/\/\S+/gi, ' ');
  s = s.replace(/[A-Za-z]:\\[^\s`'",)]+/g, ' ');
  s = s.replace(/`([^`]{1,40})`/g, '$1');
  s = s.replace(/`[^`]+`/g, ' ');
  s = s.replace(/^\s*—\s*Ting~\s*/i, '');
  s = s.replace(/\|[^\n]+\|/g, ' ');
  s = s.replace(/^\s*#{1,6}\s*\d*\.?\s*/gm, '');
  s = s.replace(/^\s*[-*•]\s+/gm, '');
  s = s.replace(/\btôi['’]ll\b/gi, 'tôi sẽ');
  s = s.replace(/:\s*\r?\n+/g, '. ');
  s = s.replace(/\r?\n+/g, '. ');
  s = s.replace(/[*#_~>|`]/g, ' ');
  s = s.replace(/\bH\s*\.\s*D\s*\.\s*D\b/gi, 'HDD');
  s = s.replace(/\.{2,}/g, '.');
  s = s.replace(/\s*\.\s*/g, '. ');
  return s.replace(/\s+/g, ' ').trim();
}

function cleanTextForSpeech(raw, maxLen = 360, opts = {}) {
  const s = stripSpeechMarkdown(raw);
  if (!s) return '';
  const maxSentences = Number.isFinite(opts?.maxSentences) ? opts.maxSentences : Infinity;
  const parts = s.split(/(?<=[.!?…])\s+/).filter((p) => p.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length >= 3);
  if (!parts.length) return trimAtClauseBoundary(s, maxLen);
  let picked = '';
  let count = 0;
  const softFloor = Math.max(120, Math.round(maxLen * 0.78));
  for (const p of parts) {
    if (count >= maxSentences) break;
    if (!picked && p.length > maxLen) {
      return trimAtClauseBoundary(p, maxLen);
    }
    if (picked && picked.length + p.length + 1 > maxLen) {
      if (count === 1 && picked.length < 65 && maxSentences >= 2 && maxLen - picked.length - 1 >= 55) {
        const extra = trimAtClauseBoundary(p, maxLen - picked.length - 1);
        if (extra) picked = `${picked} ${extra}`;
      }
      break;
    }
    picked = picked ? `${picked} ${p}` : p;
    count += 1;
    if (picked.length >= softFloor) break;
  }
  return (picked || trimAtClauseBoundary(s, maxLen)).trim();
}

function extractUnspokenSpeech(rawText, maxLen = 680, opts = {}) {
  const s = stripSpeechMarkdown(rawText);
  if (!s) return { text: '', sentences: [] };
  const requireStrictAi = Boolean(opts?.requireStrictAi);
  const maxSentences = Number.isFinite(opts?.maxSentences) ? opts.maxSentences : Infinity;
  const allowClauseTrim = opts?.allowClauseTrim !== false;
  const parts = s.split(/(?<=[.!?…])\s+/).filter((p) => p.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length >= 4);
  if (!parts.length) {
    if (s.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length < 4) return { text: '', sentences: [] };
    if (isKnownUserSpeech(s) || isAlreadySpokenNorm(normalizeSpeechKey(s))) return { text: '', sentences: [] };
    if (requireStrictAi && !isAssistantVoiceSubtitle(s)) return { text: '', sentences: [] };
    const trimmed = s.length > maxLen ? (allowClauseTrim ? trimAtClauseBoundary(s, maxLen) : '') : s.trim();
    return trimmed ? { text: trimmed, sentences: [trimmed] } : { text: '', sentences: [] };
  }
  const kept = [];
  const seenLocal = new Set();
  let acc = '';
  for (const part of parts) {
    if (kept.length >= maxSentences) break;
    const cleanPart = part.trim();
    const norm = normalizeSpeechKey(cleanPart);
    if (!norm || norm.length < 4) continue;
    if (seenLocal.has(norm)) continue;
    if (isKnownUserSpeech(cleanPart) || isAlreadySpokenNorm(norm)) continue;
    if (requireStrictAi && !isAssistantVoiceSubtitle(cleanPart)) continue;
    if (cleanPart.length > maxLen) {
      if (kept.length === 0) {
        if (!allowClauseTrim) break;
        const cutFirst = trimAtClauseBoundary(cleanPart, maxLen);
        if (cutFirst) {
          seenLocal.add(normalizeSpeechKey(cutFirst));
          kept.push(cutFirst);
          acc = cutFirst;
        }
        break;
      }
      if (allowClauseTrim && acc.length < 65 && maxLen - acc.length - 1 >= 55 && kept.length < maxSentences) {
        const cutExtra = trimAtClauseBoundary(cleanPart, maxLen - acc.length - 1);
        if (cutExtra) {
          seenLocal.add(normalizeSpeechKey(cutExtra));
          kept.push(cutExtra);
          acc = `${acc} ${cutExtra}`;
        }
      }
      break;
    }
    if (acc && acc.length + cleanPart.length + 1 > maxLen) {
      if (allowClauseTrim && acc.length < 65 && maxLen - acc.length - 1 >= 55 && kept.length < maxSentences) {
        const cutExtra = trimAtClauseBoundary(cleanPart, maxLen - acc.length - 1);
        if (cutExtra) {
          seenLocal.add(normalizeSpeechKey(cutExtra));
          kept.push(cutExtra);
          acc = `${acc} ${cutExtra}`;
        }
      }
      break;
    }
    seenLocal.add(norm);
    kept.push(cleanPart);
    acc = acc ? `${acc} ${cleanPart}` : cleanPart;
  }
  return { text: acc.trim(), sentences: kept };
}

function pushStateToRenderer() {
  if (IS_SELF_TEST) return;
  const snap = readSnapshot();
  const b = snap.butler || {};
  const tu = b.tokenUsage || {};
  const hw = b.hardware || {};
  const hwSig = `${Math.round((hw.cpuPct || 0) / 5)}|${Math.round((hw.ramPct || 0) / 5)}|${hw.gpu ? `${Math.round((hw.gpu.utilPct || 0) / 5)}:${hw.gpu.tempC || 0}` : ''}`;
  const peerSig = computePeerStatusSig(b.peerSync);
  const bSig = `${tu.todayUncached || 0}|${tu.budgetPct || 0}|${b.preferences?.assistantMode || ''}|${b.preferences?.activePersona || 'fairy'}|${b.preferences?.duoMode ? 1 : 0}|${b.preferences?.speechSummaryOnly !== false ? 1 : 0}|${b.preferences?.chatterLevel || 'lively'}|${b.preferences?.clipboardWatch ? 1 : 0}|${b.preferences?.dailyTokenBudget || 0}|${b.affinity?.xp || 0}|${b.pinnedNotes?.length || 0}|${b.pomodoro?.remainingSec || 0}|${b.activeApp?.appName || ''}|${b.activeApp?.category || ''}|${hwSig}|${peerSig}`;
  const key = `${snap.mood}|${snap.emotionMood}|${snap.updatedAt}|${snap.toolCount}|${snap.invocationCount}|${snap.conversationId}|${snap.voiceConvId || ''}|${snap.lastToolError}|${snap.dialogueQuip}|${snap.lastReplySpeech}|${snap.liveTalkerText}|${snap.liveTalkerTime}|${snap.voiceActive}|${snap.voiceSessionEnded}|${snap.lastVoiceText}|${snap.lastVoiceTime}|${snap.sidecarPort}|${snap.recentConversations?.length || 0}|${bSig}`;
  if (key === lastStateKey) return;
  lastStateKey = key;
  emitEvent('fairy:state', snap);
  peerSync.broadcastHostState(snap);
  scheduleSpeechFromSnapshot(snap);
}

function startTelemetryWatcher() {
  if (pollTimer) return;
  const dir = join(APP_DATA_DIR, 'plugin_data', 'fairy-zzz');
  let debounce = null;
  const schedulePush = () => {
    clearTimeout(debounce);
    debounce = setTimeout(pushStateToRenderer, 15);
  };
  const tryWatch = () => {
    if (!stateWatcher && existsSync(dir)) {
      try {
        stateWatcher = watch(dir, { persistent: false }, (_ev, file) => {
          if (file && file !== 'state.json' && !String(file).endsWith('.tmp')) return;
          schedulePush();
        });
        stateWatcher.on('error', () => {
          try { stateWatcher.close(); } catch {}
          stateWatcher = null;
        });
      } catch {
        stateWatcher = null;
      }
    }
    if (!voiceWatcher && existsSync(VOICE_CHATS_DIR)) {
      try {
        voiceWatcher = watch(VOICE_CHATS_DIR, { persistent: false }, (_ev, file) => {
          if (file && !String(file).endsWith('.json')) return;
          schedulePush();
        });
        voiceWatcher.on('error', () => {
          try { voiceWatcher.close(); } catch {}
          voiceWatcher = null;
        });
      } catch {
        voiceWatcher = null;
      }
    }
    const targetLogDir = lastObservedTranscriptDir;
    if (targetLogDir && targetLogDir !== watchedTranscriptDir && existsSync(targetLogDir)) {
      if (transcriptWatcher) {
        try { transcriptWatcher.close(); } catch {}
        transcriptWatcher = null;
      }
      try {
        watchedTranscriptDir = targetLogDir;
        transcriptWatcher = watch(targetLogDir, { persistent: false }, (_ev, file) => {
          if (file && file !== 'transcript.jsonl') return;
          schedulePush();
        });
        transcriptWatcher.on('error', () => {
          try { transcriptWatcher.close(); } catch {}
          transcriptWatcher = null;
          watchedTranscriptDir = '';
        });
      } catch {
        transcriptWatcher = null;
        watchedTranscriptDir = '';
      }
    }
  };

  tryWatch();
  pollTimer = setInterval(() => {
    tryWatch();
    pushStateToRenderer();
  }, 200);
}

let voiceWorker = null;
let voiceWorkerReady = false;
let voiceWorkerBuf = '';
let voiceReqSeq = 0;
const voicePending = new Map();

function rejectPendingVoice(reason) {
  for (const [id, entry] of voicePending.entries()) {
    clearTimeout(entry.timer);
    entry.resolve({ ok: false, error: reason });
    voicePending.delete(id);
  }
}

function startVoiceWorker() {
  if (!IS_WIN || IS_SMOKE_TEST || IS_SELF_TEST || voiceWorker || !existsSync(VOICE_WORKER_SCRIPT)) return;
  try {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', VOICE_WORKER_SCRIPT],
      {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      }
    );
    voiceWorker = child;
    voiceWorkerReady = false;
    voiceWorkerBuf = '';

    child.stdout.setEncoding('utf-8');
    child.stdout.on('data', (chunk) => {
      voiceWorkerBuf += chunk;
      const lines = voiceWorkerBuf.split(/\r?\n/);
      voiceWorkerBuf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.ready) {
            voiceWorkerReady = true;
            syncAntigravityMuteState(true);
            continue;
          }
          if (typeof msg.id === 'number' && voicePending.has(msg.id)) {
            const p = voicePending.get(msg.id);
            clearTimeout(p.timer);
            voicePending.delete(msg.id);
            p.resolve(msg);
          }
        } catch {
          // Ignore non-JSON stdout line.
        }
      }
    });

    child.on('exit', () => {
      if (voiceWorker === child) {
        voiceWorker = null;
        voiceWorkerReady = false;
      }
      rejectPendingVoice('worker_exited');
    });
    child.on('error', () => {
      if (voiceWorker === child) {
        voiceWorker = null;
        voiceWorkerReady = false;
      }
      rejectPendingVoice('worker_error');
    });
  } catch {
    voiceWorker = null;
  }
}

let autoMuteAntigravity = true;
let agVoiceModeOpen = false;
let lastAppliedAgMute = null;

function syncAntigravityMuteState(force = false) {
  if (!IS_WIN || IS_SMOKE_TEST || IS_SELF_TEST || !voiceWorkerReady) return;
  const shouldMute = Boolean(ttsEnabled && autoMuteAntigravity && agVoiceModeOpen);
  if (!force && lastAppliedAgMute === shouldMute) return;
  lastAppliedAgMute = shouldMute;
  sendVoiceWorkerCommand(shouldMute ? 'MUTE_ANTIGRAVITY' : 'UNMUTE_ANTIGRAVITY', {}, 1500).catch(() => {});
}

function sendVoiceWorkerCommand(cmd, extra = {}, timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (!IS_WIN) {
      resolve({ ok: false, error: 'not_windows' });
      return;
    }
    if (!voiceWorker) startVoiceWorker();
    if (!voiceWorker || !voiceWorker.stdin || voiceWorker.killed) {
      resolve({ ok: false, error: 'worker_unavailable' });
      return;
    }
    const id = ++voiceReqSeq;
    const timer = setTimeout(() => {
      voicePending.delete(id);
      resolve({ ok: false, error: 'worker_timeout' });
    }, timeoutMs);
    voicePending.set(id, { resolve, timer });
    try {
      voiceWorker.stdin.write(`${JSON.stringify({ id, cmd, ...extra })}\n`);
    } catch {
      clearTimeout(timer);
      voicePending.delete(id);
      resolve({ ok: false, error: 'worker_write_failed' });
    }
  });
}

function triggerMacAntigravityAction(mode) {
  try {
    const script =
      mode === 'focus-chat'
        ? 'tell application "Antigravity" to activate'
        : `
          tell application "Antigravity" to activate
          delay 0.15
          tell application "System Events"
            tell process "Antigravity"
              if (count of windows) > 0 then
                set targetBtn to missing value
                try
                  set targetBtn to first button of entire contents of window 1 whose (name contains "Voice" or description contains "Voice" or name contains "Live" or name contains "Talk") and (name does not contain "Record")
                end try
                if targetBtn is not missing value then
                  click targetBtn
                else
                  set p to position of window 1
                  set s to size of window 1
                  set winRight to (item 1 of p) + (item 1 of s)
                  set winBottom to (item 2 of p) + (item 2 of s)
                  click at {winRight - 44, winBottom - 34}
                end if
              end if
            end tell
          end tell`;
    execFileSync('osascript', ['-e', script], { stdio: 'pipe', timeout: 3000 });
    return { ok: true, method: `mac-osascript:${mode}` };
  } catch (err) {
    return { ok: false, error: err?.message || 'mac_accessibility_permission_needed' };
  }
}

async function triggerAntigravityVoice(payload = {}) {
  const mode = String(payload?.mode || 'voice-mode');
  if (IS_MAC) return triggerMacAntigravityAction(mode);
  if (!IS_WIN) return { ok: false, error: 'unsupported_platform' };

  const cmd =
    mode === 'win-voice'
      ? 'WIN_VOICE'
      : mode === 'focus-chat'
        ? 'FOCUS_CHAT'
        : 'VOICE_MODE';
  const shouldMuteNow = cmd === 'VOICE_MODE' && Boolean(ttsEnabled && autoMuteAntigravity);
  if (shouldMuteNow) {
    agVoiceModeOpen = true;
    lastAppliedAgMute = true;
  }
  return sendVoiceWorkerCommand(
    cmd,
    { muteAg: shouldMuteNow },
    voiceWorkerReady ? 4500 : 8000
  );
}

function resolveFfmpegExe() {
  const candidates = ['C:\\ffmpeg\\bin\\ffmpeg.EXE', 'C:\\ffmpeg\\bin\\ffmpeg.exe', 'ffmpeg'];
  for (const p of candidates) {
    if (p === 'ffmpeg' || existsSync(p)) return p;
  }
  return 'ffmpeg';
}

async function injectToAntigravityChat(payload = {}) {
  if (!IS_WIN) {
    if (payload.autoSend && payload.text) {
      return executeHybridAction({
        action: 'send-message',
        conversationId: payload.conversationId || '',
        message: payload.text,
      });
    }
    return { ok: false, error: 'not_windows' };
  }

  let kind = String(payload.kind || 'text');
  let text = String(payload.text || '');
  let paths = Array.isArray(payload.paths) ? [...payload.paths] : [];
  const autoSend = Boolean(payload.autoSend);
  const dropDir = join(tmpdir(), 'fairy-hdd-drops');
  try {
    mkdirSync(dropDir, { recursive: true });
  } catch {}

  if (kind === 'web-image') {
    let saved = '';
    const dataUrl = String(payload.imageDataUrl || '');
    const imgUrl = String(payload.imageUrl || '');
    if (dataUrl) {
      const m = dataUrl.match(/^data:image\/([a-z0-9+.-]+);base64,(.+)$/i);
      if (m) {
        try {
          const buf = Buffer.from(m[2], 'base64');
          if (buf.length > 0 && buf.length <= 15 * 1024 * 1024) {
            const rawExt = String(m[1] || 'png').split('+')[0].toLowerCase();
            const ext = ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'].includes(rawExt) ? `.${rawExt}` : '.png';
            const outPath = join(dropDir, `web-${Date.now()}${ext}`);
            writeFileSync(outPath, buf);
            saved = outPath;
          }
        } catch {}
      }
    }
    if (!saved && /^https?:\/\//i.test(imgUrl) && typeof fetch === 'function') {
      try {
        const res = await fetch(imgUrl, { signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const ab = await res.arrayBuffer();
          const buf = Buffer.from(ab);
          if (buf.length > 0 && buf.length <= 15 * 1024 * 1024) {
            const ctype = String(res.headers.get('content-type') || '').toLowerCase();
            let ext = '.png';
            if (ctype.includes('jpeg') || /\.jpe?g(?:$|\?)/i.test(imgUrl)) ext = '.jpg';
            else if (ctype.includes('webp') || /\.webp(?:$|\?)/i.test(imgUrl)) ext = '.webp';
            else if (ctype.includes('gif') || /\.gif(?:$|\?)/i.test(imgUrl)) ext = '.gif';
            const outPath = join(dropDir, `web-${Date.now()}${ext}`);
            writeFileSync(outPath, buf);
            saved = outPath;
          }
        }
      } catch {}
    }
    if (saved) {
      kind = 'image';
      paths = [saved];
    } else if (imgUrl || payload.url) {
      kind = 'url';
      text = text ? `${imgUrl || payload.url}\n${text}` : (imgUrl || payload.url);
    } else {
      return { ok: false, error: 'web_image_download_failed' };
    }
  }

  if (kind === 'image' && paths.length > 0) {
    const ff = resolveFfmpegExe();
    paths = paths.map((p, idx) => {
      const ext = extname(p).toLowerCase();
      if (ext !== '.webp' && ext !== '.svg') return p;
      const outPng = join(dropDir, `conv-${Date.now()}-${idx}.png`);
      try {
        execFileSync(ff, ['-y', '-v', 'error', '-i', p, outPng], { timeout: 8000, windowsHide: true });
        if (existsSync(outPng)) return outPng;
      } catch {}
      return p;
    });
  }

  const res = await sendVoiceWorkerCommand(
    'INJECT_TO_CHAT',
    { kind, text, paths, autoSend },
    voiceWorkerReady ? 9000 : 12000
  );

  if ((!res || !res.ok) && res?.error === 'window_not_found' && autoSend && text) {
    return executeHybridAction({
      action: 'send-message',
      conversationId: payload.conversationId || '',
      message: text,
    });
  }
  return res || { ok: false, error: 'inject_failed' };
}

function postToSidecar(port, token, reqPath, bodyObj, timeoutMs = 2500) {
  return new Promise((resolve) => {
    if (!port) {
      resolve({ status: 0, data: null });
      return;
    }
    const payload = JSON.stringify(bodyObj || {});
    const req = httpRequest(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...(token ? { 'X-Sidecar-Token': token } : {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        let out = '';
        res.on('data', (chunk) => {
          out += chunk;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode || 0, data: out ? JSON.parse(out) : null });
          } catch {
            resolve({ status: res.statusCode || 0, data: null });
          }
        });
      }
    );
    req.on('timeout', () => {
      try { req.destroy(); } catch {}
      resolve({ status: 0, data: null });
    });
    req.on('error', () => resolve({ status: 0, data: null }));
    req.end(payload);
  });
}

async function executeHybridAction(req = {}) {
  const action = String(req?.action || '').trim();
  if (!action) return { ok: false, error: 'missing_action' };

  const snap = readSnapshot();
  const conversationId = String(req?.conversationId || snap.conversationId || '').trim();
  const message = String(req?.message || '').trim();
  const title = String(req?.title || '').trim();
  const cmdId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const cmdPayload = {
    id: cmdId,
    action,
    conversationId,
    message,
    title,
    ts: Date.now(),
  };

  try {
    mkdirSync(dirname(BRIDGE_INBOX_FILE), { recursive: true });
    writeFileSync(BRIDGE_INBOX_FILE, JSON.stringify(cmdPayload), 'utf-8');
  } catch {
    // Ignore inbox write error.
  }

  const endpoint = discoverSidecarEndpoint();
  let httpResult = { status: 0, data: null };
  if (endpoint.port > 0) {
    httpResult = await postToSidecar(endpoint.port, endpoint.token, '/api/bridge/action', cmdPayload, 2500);
    if (httpResult.status >= 200 && httpResult.status < 300 && httpResult.data?.ok) {
      if (httpResult.data.executedDirect) {
        try {
          writeFileSync(BRIDGE_INBOX_FILE, JSON.stringify({ ...cmdPayload, executed: true, executedAt: Date.now() }), 'utf-8');
        } catch {}
      }
      return { ...httpResult.data, sidecarPort: endpoint.port };
    }
  }

  if ((action === 'send-message' || action === 'new-conversation') && process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN) {
    try {
      const lsCandidates = IS_MAC
        ? [
            '/Applications/Antigravity.app/Contents/Resources/bin/language_server',
            join(homedir(), 'Applications', 'Antigravity.app', 'Contents/Resources/bin/language_server'),
          ]
        : [join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'resources', 'bin', 'language_server.exe')];
      const defaultLsExe = lsCandidates.find((p) => existsSync(p)) || '';
      const lsExe = process.env.ANTIGRAVITY_AGENTAPI_EXE || defaultLsExe;
      if (lsExe) {
        const args =
          action === 'new-conversation'
            ? ['agentapi', 'new-conversation', '--model', String(req?.model || 'flash'), message || 'Xin chào Fairy.']
            : ['agentapi', 'send-message', conversationId, message];
        const out = execFileSync(lsExe, args, { encoding: 'utf-8', env: { ...process.env }, windowsHide: true, timeout: 8000 });
        writeFileSync(BRIDGE_INBOX_FILE, JSON.stringify({ ...cmdPayload, executed: true, executedAt: Date.now() }), 'utf-8');
        return { ok: true, executedDirect: true, via: 'direct-agentapi', result: out.trim() ? JSON.parse(out) : {} };
      }
    } catch {
      // Fall through to queued inbox result.
    }
  }

  return {
    ok: true,
    queued: true,
    via: 'bridge-inbox',
    sidecarPort: endpoint.port,
    needsReload: httpResult.status === 404,
  };
}

let ttsWorker = null;
let ttsWorkerReady = false;
let ttsWorkerBuf = '';
let ttsReqSeq = 0;
const ttsPending = new Map();
let ttsEnabled = true;
let ttsBusy = false;
const ttsSpeechQueue = [];
let lastDuoReactAt = 0;
let ttsBaselineReady = false;
const spokenStateByConv = new Map();
let voiceDebounceTimer = null;
let vcDebounceTimer = null;
let stopDebounceTimer = null;

const spokenVoiceKeys = new Set();
const spokenVoiceNorms = new Map();

function markSpokenVoiceKey(key) {
  if (!key) return;
  spokenVoiceKeys.add(key);
  if (spokenVoiceKeys.size > 120) {
    const oldest = spokenVoiceKeys.values().next().value;
    if (oldest !== undefined) spokenVoiceKeys.delete(oldest);
  }
}

function markSpokenVoiceNorm(text, now = Date.now()) {
  const norm = normalizeSpeechKey(text);
  if (!norm || norm.length < 4) return;
  spokenVoiceNorms.set(norm, now);
  if (spokenVoiceNorms.size > 150) {
    const oldest = spokenVoiceNorms.keys().next().value;
    if (oldest !== undefined) spokenVoiceNorms.delete(oldest);
  }
}

function isAlreadySpokenNorm(norm, now = Date.now()) {
  if (!norm) return false;
  const exactTs = spokenVoiceNorms.get(norm);
  if (exactTs !== undefined && now - exactTs < 75_000) return true;
  if (norm.length >= 14) {
    for (const [prev, ts] of spokenVoiceNorms.entries()) {
      if (now - ts < 35_000 && prev.length >= 14 && (prev.includes(norm) || prev.startsWith(norm))) {
        return true;
      }
    }
  }
  const curWords = norm.split(' ').filter(Boolean);
  if (curWords.length >= 5) {
    const curSet = new Set(curWords);
    const curHead = curWords.slice(0, 3);
    for (const [prev, ts] of spokenVoiceNorms.entries()) {
      if (now - ts >= 28_000) continue;
      const prevWords = prev.split(' ').filter(Boolean);
      if (prevWords.length < 5) continue;
      const prevSet = new Set(prevWords);
      const smaller = curSet.size <= prevSet.size ? curSet : prevSet;
      const larger = curSet.size <= prevSet.size ? prevSet : curSet;
      let overlap = 0;
      for (const w of smaller) {
        if (larger.has(w)) overlap += 1;
      }
      const ratio = overlap / smaller.size;
      if (ratio >= 0.8) return true;
      if (ratio >= 0.72) {
        const prevHeadSet = new Set(prevWords.slice(0, 4));
        let headMatch = 0;
        for (const hw of curHead) {
          if (prevHeadSet.has(hw)) headMatch += 1;
        }
        if (headMatch >= 2) return true;
      }
    }
  }
  return false;
}

function getConvSpokenState(convId) {
  const key = convId || 'default';
  if (!spokenStateByConv.has(key)) {
    spokenStateByConv.set(key, {
      lastVoiceKey: '',
      lastVcKey: '',
      lastStopKey: '',
      lastText: '',
      incompletePrefix: '',
      turnSpokenChars: 0,
      turnSpokenSentences: 0,
      turnLastSpokenAt: 0,
      turnExhausted: false,
      turnSpokenBy: '',
      lastVoiceStreamActivityAt: 0,
      lastObservedInvCount: 0,
      lastObservedDoneAt: 0,
      lastObservedEvent: '',
      lastObservedPrompt: '',
      lastObservedUserVoiceTime: 0,
    });
  }
  return spokenStateByConv.get(key);
}

function resetConvTurnBudget(st) {
  if (!st) return;
  st.turnSpokenChars = 0;
  st.turnSpokenSentences = 0;
  st.turnExhausted = false;
  st.turnSpokenBy = '';
}

function syncConvTurnBudget(st, snap, now = Date.now()) {
  if (!st || !snap) return false;
  const normPrompt = normalizeSpeechKey(snap.lastPromptPreview || '');
  const invCount = Number(snap.invocationCount) || 0;
  const doneAt = Number(snap.doneAt) || 0;
  const lastEv = String(snap.lastEvent || '');
  const userVoiceTime = Number(snap.lastUserVoiceTime) || 0;

  let shouldReset = false;
  if (normPrompt && st.lastObservedPrompt && normPrompt !== st.lastObservedPrompt) {
    shouldReset = true;
  } else if (invCount > 0 && st.lastObservedInvCount > 0 && invCount > st.lastObservedInvCount) {
    shouldReset = true;
  } else if (
    lastEv === 'PreInvocation' &&
    st.lastObservedEvent !== 'PreInvocation' &&
    (st.lastObservedEvent !== '' || (Number(st.turnSpokenChars) || 0) > 0)
  ) {
    shouldReset = true;
  } else if (userVoiceTime > 0 && st.lastObservedUserVoiceTime > 0 && userVoiceTime > st.lastObservedUserVoiceTime) {
    shouldReset = true;
  } else if (
    doneAt > 0 &&
    st.lastObservedDoneAt > 0 &&
    doneAt > st.lastObservedDoneAt + 3000 &&
    now - (Number(st.turnLastSpokenAt) || 0) > 10_000
  ) {
    shouldReset = true;
  }

  if (normPrompt) st.lastObservedPrompt = normPrompt;
  if (invCount > st.lastObservedInvCount) st.lastObservedInvCount = invCount;
  if (doneAt > st.lastObservedDoneAt) st.lastObservedDoneAt = doneAt;
  if (userVoiceTime > st.lastObservedUserVoiceTime) st.lastObservedUserVoiceTime = userVoiceTime;
  if (lastEv) st.lastObservedEvent = lastEv;

  if (shouldReset) {
    resetConvTurnBudget(st);
  }
  return shouldReset;
}

function markAllSentencesSeen(rawText, now = Date.now()) {
  const s = stripSpeechMarkdown(rawText);
  if (!s) return;
  markSpokenVoiceNorm(s, now);
  const parts = s.split(/(?<=[.!?…])\s+/);
  for (const part of parts) {
    const clean = part.trim();
    if (clean.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length >= 4) {
      markSpokenVoiceNorm(clean, now);
    }
  }
}

function rejectPendingTts(reason) {
  for (const [id, entry] of ttsPending.entries()) {
    clearTimeout(entry.timer);
    entry.resolve({ ok: false, error: reason });
    ttsPending.delete(id);
  }
}

function startTtsWorker() {
  if (IS_SMOKE_TEST || IS_SELF_TEST || ttsWorker || !existsSync(TTS_PYTHON_EXE) || !existsSync(TTS_DAEMON_SCRIPT)) return;
  try {
    const childEnv = { ...process.env };
    if (IS_MAC) {
      childEnv.PATH = `/opt/homebrew/bin:/usr/local/bin:${childEnv.PATH || '/usr/bin:/bin'}`;
      childEnv.PYTORCH_ENABLE_MPS_FALLBACK = childEnv.PYTORCH_ENABLE_MPS_FALLBACK || '1';
    }
    const child = spawn(TTS_PYTHON_EXE, [TTS_DAEMON_SCRIPT], {
      env: childEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    ttsWorker = child;
    ttsWorkerReady = false;
    ttsWorkerBuf = '';

    child.stdout.setEncoding('utf-8');
    child.stdout.on('data', (chunk) => {
      ttsWorkerBuf += chunk;
      const lines = ttsWorkerBuf.split(/\r?\n/);
      ttsWorkerBuf = lines.pop() || '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (typeof msg.ready === 'boolean') {
            ttsWorkerReady = msg.ready;
            continue;
          }
          if (typeof msg.id === 'number' && ttsPending.has(msg.id)) {
            const p = ttsPending.get(msg.id);
            if (msg.chunk === true) {
              const fileName = String(msg.out || '').split(/[\\/]/).pop();
              if (fileName && typeof p.onChunk === 'function') {
                p.onChunk({
                  reqId: msg.id,
                  url: `/assets/voice/${fileName}?t=${Date.now()}`,
                  text: p.text,
                  clause: msg.clause || '',
                  chunkIndex: Number(msg.chunkIndex) || 0,
                  totalChunks: Number(msg.totalChunks) || 1,
                });
              }
              continue;
            }
            clearTimeout(p.timer);
            ttsPending.delete(msg.id);
            p.resolve(msg);
          }
        } catch {
          // Ignore non-JSON stdout line.
        }
      }
    });

    child.on('exit', () => {
      if (ttsWorker === child) {
        ttsWorker = null;
        ttsWorkerReady = false;
      }
      rejectPendingTts('tts_worker_exited');
    });
    child.on('error', () => {
      if (ttsWorker === child) {
        ttsWorker = null;
        ttsWorkerReady = false;
      }
      rejectPendingTts('tts_worker_error');
    });
  } catch {
    ttsWorker = null;
  }
}

function runTtsSynthesis(text, onChunk = null, timeoutMs = 75000, personaOverride = '', synthOpts = {}) {
  return new Promise((resolve) => {
    const maxChars = Math.max(120, Math.min(680, Number(synthOpts?.maxChars) || 680));
    const maxClauses = Math.max(1, Math.min(4, Number(synthOpts?.maxClauses) || 3));
    const maxSentences = Number.isFinite(synthOpts?.maxSentences) ? synthOpts.maxSentences : Infinity;
    const cleaned = cleanTextForSpeech(text, maxChars, { maxSentences });
    if (!cleaned || IS_SMOKE_TEST || IS_SELF_TEST) {
      resolve({ ok: false, error: 'empty_or_smoke' });
      return;
    }
    if (!ttsWorker) startTtsWorker();
    if (!ttsWorker || !ttsWorker.stdin || ttsWorker.killed) {
      resolve({ ok: false, error: 'tts_unavailable' });
      return;
    }
    const id = ++ttsReqSeq;
    const defaultPersona = resolveLocalDefaultPersona();
    const persona = (personaOverride === 'youkai' || personaOverride === 'fairy') ? personaOverride : defaultPersona;
    const fileName = `live-${id % 16}.wav`;
    const outPath = join(PLUGIN_ROOT, 'assets', 'voice', fileName);
    let sawChunk = false;
    const timer = setTimeout(() => {
      if (ttsPending.has(id)) {
        ttsPending.delete(id);
        resolve({ ok: false, error: 'tts_timeout' });
      }
    }, timeoutMs);
    ttsPending.set(id, {
      timer,
      text: cleaned,
      onChunk: (chunkPayload) => {
        sawChunk = true;
        if (typeof onChunk === 'function') onChunk({ ...chunkPayload, persona });
      },
      resolve: (res) => {
        const resName = String(res?.out || '').split(/[\\/]/).pop() || fileName;
        resolve({ ...res, reqId: id, persona, sawChunk, url: `/assets/voice/${resName}?t=${Date.now()}`, text: cleaned });
      },
    });
    try {
      ttsWorker.stdin.write(`${JSON.stringify({ id, text: cleaned, out: outPath, persona, maxChars, maxClauses })}\n`, 'utf-8');
    } catch {
      clearTimeout(timer);
      ttsPending.delete(id);
      resolve({ ok: false, error: 'tts_write_failed' });
    }
  });
}

function maybeAppendDuoReaction(entry) {
  if (!entry || entry.skipDuoReact || !ttsEnabled) return;
  const prefsNow = butler.loadMemory().preferences || {};
  if (!prefsNow.duoMode || prefsNow.chatterLevel === 'quiet') return;
  if (readSnapshot()?.voiceActive) return;
  const now = Date.now();
  if (now - lastDuoReactAt < 10_000) return;
  const react = pickDuoReaction(entry.text, entry.persona, entry.duoHint || '', now);
  if (!react || !react.text) return;
  const reactText = cleanTextForSpeech(react.text, 680);
  if (!reactText) return;
  lastDuoReactAt = now;
  ttsSpeechQueue.push({
    text: reactText,
    persona: react.persona,
    skipDuoReact: true,
    duoHint: react.category || '',
    isConversationReply: false,
    replaceQueue: false,
    maxChars: 360,
    maxClauses: 2,
    maxSentences: Infinity,
  });
  if (ttsSpeechQueue.length > 8) ttsSpeechQueue.shift();
}

async function enqueueFairySpeech(text, opts = {}) {
  const cfg = (opts && typeof opts === 'object') ? opts : {};
  const isConvReply = Boolean(cfg.isConversationReply);
  const compactSummary = isConvReply && isSpeechSummaryOnly();
  const maxLen = compactSummary ? SUMMARY_MAX_CHARS : 680;
  const maxSentences = compactSummary ? SUMMARY_MAX_SENTENCES : Infinity;
  const maxClauses = compactSummary ? 2 : 3;
  const cleaned = cleanTextForSpeech(text, maxLen, { maxSentences });
  if (typeof global.__fairyTestEnqueueHook === 'function') {
    if (!cleaned || !ttsEnabled) return { ok: false, skipped: true };
    const defaultPersona = resolveLocalDefaultPersona();
    const reqPersona = (cfg.persona === 'youkai' || cfg.persona === 'fairy') ? cfg.persona : defaultPersona;
    const entry = {
      text: cleaned,
      persona: reqPersona,
      skipDuoReact: Boolean(cfg.skipDuoReact),
      duoHint: String(cfg.duoHint || ''),
      isConversationReply: isConvReply,
      replaceQueue: Boolean(cfg.replaceQueue),
      maxChars: maxLen,
      maxClauses,
      maxSentences,
    };
    global.__fairyTestEnqueueHook(entry);
    return { ok: true, mocked: true, entry };
  }
  if (!cleaned || !ttsEnabled || IS_SMOKE_TEST || IS_SELF_TEST) return { ok: false, skipped: true };
  if (peerSync.getStatusSnapshot().role === 'satellite' && !peerSync.hasLocalAny()) {
    return { ok: false, skipped: true, standbyPortalOnly: true };
  }
  const defaultPersona = butler.loadMemory().preferences?.activePersona === 'youkai' ? 'youkai' : 'fairy';
  const reqPersona = (cfg.persona === 'youkai' || cfg.persona === 'fairy') ? cfg.persona : defaultPersona;
  const entry = {
    text: cleaned,
    persona: reqPersona,
    skipDuoReact: Boolean(cfg.skipDuoReact),
    duoHint: String(cfg.duoHint || ''),
    isConversationReply: isConvReply,
    replaceQueue: Boolean(cfg.replaceQueue),
    maxChars: maxLen,
    maxClauses,
    maxSentences,
  };

  if (ttsBusy) {
    if (entry.replaceQueue && ttsSpeechQueue.length > 0) {
      const kept = ttsSpeechQueue.filter((item) => !item.isConversationReply);
      ttsSpeechQueue.length = 0;
      ttsSpeechQueue.push(...kept);
    }
    const tail = ttsSpeechQueue[ttsSpeechQueue.length - 1];
    if (!tail || tail.text !== entry.text || tail.persona !== entry.persona) {
      ttsSpeechQueue.push(entry);
      if (ttsSpeechQueue.length > 8) ttsSpeechQueue.shift();
      maybeAppendDuoReaction(entry);
    }
    return { ok: true, queued: true };
  }

  ttsBusy = true;
  let current = entry;
  maybeAppendDuoReaction(entry);
  let lastRes = { ok: false };
  try {
    while (current && current.text) {
      const active = current;
      if (peerSync.shouldUseRemoteTts()) {
        const remoteRes = await peerSync.requestRemoteTts({
          text: active.text,
          persona: active.persona,
          maxChars: active.maxChars,
          maxClauses: active.maxClauses,
        });
        if (remoteRes && remoteRes.ok && ttsEnabled) {
          emitEvent('fairy:speak', {
            reqId: Date.now() % 100000,
            persona: active.persona,
            url: remoteRes.url,
            text: active.text,
            chunkIndex: 0,
            totalChunks: 1,
            replaceQueue: Boolean(active.replaceQueue),
          });
          lastRes = remoteRes;
          current = ttsEnabled && ttsSpeechQueue.length > 0 ? ttsSpeechQueue.shift() : null;
          continue;
        }
      }
      const isRemoteOwner = peerSync.isConnected() && !peerSync.isPersonaLocal(active.persona);
      const deliverChunk = (chunkPayload) => {
        if (!ttsEnabled) return;
        const fullPayload = {
          ...chunkPayload,
          replaceQueue: Boolean(active.replaceQueue && (Number(chunkPayload.chunkIndex) || 0) === 0),
        };
        if (isRemoteOwner) {
          peerSync.sendRemoteSpeakChunk(fullPayload);
        } else {
          emitEvent('fairy:speak', fullPayload);
        }
      };
      lastRes = await runTtsSynthesis(
        active.text,
        deliverChunk,
        60000,
        active.persona,
        {
          maxChars: active.maxChars,
          maxClauses: active.maxClauses,
          maxSentences: active.maxSentences,
        }
      );
      if (lastRes.ok && !lastRes.sawChunk && ttsEnabled) {
        deliverChunk({
          reqId: lastRes.reqId || 0,
          persona: lastRes.persona || active.persona,
          url: lastRes.url,
          text: lastRes.text || active.text,
          chunkIndex: 0,
          totalChunks: 1,
        });
      }
      current = ttsEnabled && ttsSpeechQueue.length > 0 ? ttsSpeechQueue.shift() : null;
    }
  } finally {
    ttsBusy = false;
    if (!ttsEnabled) ttsSpeechQueue.length = 0;
  }
  return lastRes;
}

function getVoiceCandidate(snap) {
  if (!snap || !snap.liveTalkerText) return { key: '', text: '', rawText: '', complete: true, fromUia: false };
  const timeStr = String(snap.liveTalkerTime || '');
  const fromUia = timeStr.startsWith('uia:');
  if (!fromUia && timeStr) {
    const tsMs = /^\d+$/.test(timeStr) ? Number(timeStr) : Date.parse(timeStr) || 0;
    if (tsMs > 0 && Date.now() - tsMs > 45_000) {
      return { key: '', text: '', rawText: '', complete: true, fromUia: false };
    }
  }
  const text = cleanTextForSpeech(snap.liveTalkerText, 680);
  if (!text) return { key: '', text: '', rawText: '', complete: true, fromUia };
  return {
    key: `live:${snap.conversationId}:${timeStr}:${text.slice(0, 80)}`,
    text,
    rawText: snap.liveTalkerText,
    complete: Boolean(snap.liveTalkerComplete),
    fromUia,
  };
}

function getVcCandidate(snap) {
  if (!snap || snap.vcFileEnded || snap.voiceSessionEnded || !snap.lastVoiceText) {
    return { key: '', text: '', rawText: '' };
  }
  const vTime = Number(snap.lastVoiceTime) || 0;
  if (vTime > 0 && Date.now() - vTime > 35_000) {
    return { key: '', text: '', rawText: '' };
  }
  const text = cleanTextForSpeech(snap.lastVoiceText, 680);
  if (!text) return { key: '', text: '', rawText: '' };
  const stamp = snap.lastVoiceTime || snap.updatedAt || '';
  const vcId = snap.voiceConvId || snap.conversationId;
  return {
    key: `vc:${vcId}:${stamp}:${text.slice(0, 80)}`,
    text,
    rawText: snap.lastVoiceText,
  };
}

function getStopCandidate(snap) {
  if (!snap || (snap.lastEvent !== 'Stop' && snap.mood !== 'done')) return { key: '', text: '' };
  const quip = String(snap.dialogueQuip || '').trim();
  const safeQuip = quip.startsWith('🎙️') ? '' : cleanTextForSpeech(quip, 360);
  const text = snap.lastReplySpeech || safeQuip;
  if (!text) return { key: '', text: '' };
  const stamp = snap.doneAt || snap.updatedAt || '';
  return { key: `${snap.conversationId}:${stamp}:${text.slice(0, 60)}`, text };
}

function dispatchVoiceCandidate(cand, st, source = 'voice', budgetSt = st) {
  if (!ttsEnabled || !cand || !cand.key || spokenVoiceKeys.has(cand.key)) return;
  markSpokenVoiceKey(cand.key);

  let rawSource = cand.rawText || cand.text;
  if (st.incompletePrefix && cand.rawText && cand.rawText.startsWith(st.incompletePrefix)) {
    const suffix = cand.rawText.slice(st.incompletePrefix.length).trim();
    if (suffix) rawSource = suffix;
  }
  if (typeof cand.complete === 'boolean') {
    st.incompletePrefix = cand.complete ? '' : (cand.rawText || '');
  }

  if (isKnownUserSpeech(rawSource) || isKnownUserSpeech(cand.rawText)) return;

  const b = budgetSt || st;
  const now = Date.now();
  const summaryOnly = isSpeechSummaryOnly();
  if (summaryOnly) {
    const streamSilentMs = b.lastVoiceStreamActivityAt > 0 ? now - b.lastVoiceStreamActivityAt : 0;
    const spokenSilentMs = b.turnLastSpokenAt > 0 ? now - b.turnLastSpokenAt : 0;
    if (b.lastVoiceStreamActivityAt > 0 && streamSilentMs > 12_000 && spokenSilentMs > 12_000) {
      resetConvTurnBudget(b);
    }
    b.lastVoiceStreamActivityAt = now;

    if (b.turnExhausted) {
      markAllSentencesSeen(rawSource, now);
      return;
    }

    const remChars = Math.max(0, SUMMARY_MAX_CHARS - (Number(b.turnSpokenChars) || 0));
    const remSentences = Math.max(0, SUMMARY_MAX_SENTENCES - (Number(b.turnSpokenSentences) || 0));
    if (remSentences <= 0 || remChars < 35) {
      b.turnExhausted = true;
      markAllSentencesSeen(rawSource, now);
      return;
    }

    const { text: unspoken, sentences } = extractUnspokenSpeech(rawSource, remChars, {
      requireStrictAi: Boolean(cand.fromUia),
      maxSentences: remSentences,
      allowClauseTrim: (Number(b.turnSpokenChars) || 0) < 110,
    });
    if (!unspoken || unspoken.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length < 4) {
      if ((Number(b.turnSpokenChars) || 0) >= 110 && (!cand.fromUia || isAssistantVoiceSubtitle(rawSource))) {
        b.turnExhausted = true;
        markAllSentencesSeen(rawSource, now);
      }
      return;
    }
    if (unspoken === st.lastText || unspoken === b.lastText) return;

    const isFirstOfTurn = (Number(b.turnSpokenChars) || 0) === 0;
    st.lastText = unspoken;
    b.lastText = unspoken;
    b.turnSpokenChars = (Number(b.turnSpokenChars) || 0) + unspoken.length;
    b.turnSpokenSentences = (Number(b.turnSpokenSentences) || 0) + Math.max(1, sentences.length);
    b.turnLastSpokenAt = now;
    b.turnSpokenBy = source;
    if (
      b.turnSpokenSentences >= SUMMARY_MAX_SENTENCES ||
      b.turnSpokenChars >= Math.round(SUMMARY_MAX_CHARS * 0.72)
    ) {
      b.turnExhausted = true;
      markAllSentencesSeen(rawSource, now);
    }
    for (const s of sentences) markSpokenVoiceNorm(s, now);
    markSpokenVoiceNorm(unspoken, now);
    enqueueFairySpeech(unspoken, { isConversationReply: true, replaceQueue: isFirstOfTurn }).catch(() => {});
    return;
  }

  b.lastVoiceStreamActivityAt = now;
  const { text: unspoken, sentences } = extractUnspokenSpeech(rawSource, 680, {
    requireStrictAi: Boolean(cand.fromUia),
  });
  if (!unspoken || unspoken.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length < 4) return;
  if (unspoken === st.lastText) return;

  st.lastText = unspoken;
  for (const s of sentences) markSpokenVoiceNorm(s, now);
  markSpokenVoiceNorm(unspoken, now);
  enqueueFairySpeech(unspoken, { isConversationReply: true }).catch(() => {});
}

function scheduleSpeechFromSnapshot(snap) {
  if (!snap || (!snap.conversationId && !snap.voiceConvId)) return;
  const voiceInit = getVoiceCandidate(snap);
  const vcInit = getVcCandidate(snap);
  const stopInit = getStopCandidate(snap);
  const convState = getConvSpokenState(snap.conversationId || snap.voiceConvId);
  const vcState = getConvSpokenState(snap.voiceConvId || snap.conversationId);

  if (!ttsBaselineReady) {
    ttsBaselineReady = true;
    convState.lastVoiceKey = voiceInit.key;
    markSpokenVoiceKey(voiceInit.key);
    vcState.lastVcKey = vcInit.key;
    markSpokenVoiceKey(vcInit.key);
    convState.lastStopKey = stopInit.key;
    convState.lastText = voiceInit.text || vcInit.text || stopInit.text || '';
    vcState.lastText = convState.lastText;
    syncConvTurnBudget(convState, snap);
    markSpokenVoiceNorm(voiceInit.text);
    markSpokenVoiceNorm(voiceInit.rawText);
    markSpokenVoiceNorm(vcInit.text);
    markSpokenVoiceNorm(vcInit.rawText);
    markSpokenVoiceNorm(snap.liveTalkerText);
    markSpokenVoiceNorm(snap.lastVoiceText);
    markSpokenVoiceNorm(stopInit.text);
    return;
  }
  syncConvTurnBudget(convState, snap);
  if (!ttsEnabled || IS_SMOKE_TEST || IS_SELF_TEST) return;

  // Luồng 1: Phụ đề trực tiếp (UIA / Hook)
  if (voiceInit.key && voiceInit.key !== convState.lastVoiceKey && !spokenVoiceKeys.has(voiceInit.key)) {
    convState.lastVoiceKey = voiceInit.key;
    if (voiceInit.complete) {
      clearTimeout(voiceDebounceTimer);
      voiceDebounceTimer = null;
      dispatchVoiceCandidate(voiceInit, convState, 'voice', convState);
    } else {
      clearTimeout(voiceDebounceTimer);
      const capturedVoice = { ...voiceInit };
      voiceDebounceTimer = setTimeout(() => {
        voiceDebounceTimer = null;
        dispatchVoiceCandidate(capturedVoice, convState, 'voice', convState);
      }, 320);
    }
  }

  // Luồng 2: Đối chiếu voice_chats/*.json (ROLE_VOICE xác thực 100% AI, phát bù mọi câu UIA lỡ bỏ sót kể cả ở cuộc hội thoại mới chưa chạy hook)
  if (vcInit.key && vcInit.key !== vcState.lastVcKey && !spokenVoiceKeys.has(vcInit.key)) {
    vcState.lastVcKey = vcInit.key;
    clearTimeout(vcDebounceTimer);
    const capturedVc = { ...vcInit };
    const capturedVcState = vcState;
    vcDebounceTimer = setTimeout(() => {
      vcDebounceTimer = null;
      dispatchVoiceCandidate(capturedVc, capturedVcState, 'vc', convState);
    }, 160);
  }

  // Luồng 3: Tóm tắt câu mở đầu khi lượt agent kết thúc (Stop)
  if (stopInit.key && stopInit.key !== convState.lastStopKey) {
    const ageMs = Date.now() - Math.max(Number(snap.doneAt) || 0, Number(snap.updatedAt) || 0);
    if (ageMs > 25000 && !convState.lastStopKey) {
      convState.lastStopKey = stopInit.key;
      return;
    }
    clearTimeout(stopDebounceTimer);
    stopDebounceTimer = setTimeout(() => {
      const latest = typeof global.__fairyTestSnapshotProvider === 'function'
        ? global.__fairyTestSnapshotProvider()
        : readSnapshot();
      const cand = getStopCandidate(latest);
      const st = getConvSpokenState(latest?.conversationId || latest?.voiceConvId);
      if (!ttsEnabled || !cand.key || cand.key === st.lastStopKey) return;
      syncConvTurnBudget(st, latest);
      st.lastStopKey = cand.key;
      st.incompletePrefix = '';
      const summaryOnly = isSpeechSummaryOnly();
      if (summaryOnly) {
        if (st.turnExhausted || st.turnSpokenBy === 'stop') {
          markAllSentencesSeen(cand.text);
          return;
        }
        const remChars = Math.max(0, SUMMARY_MAX_CHARS - (Number(st.turnSpokenChars) || 0));
        const remSentences = Math.max(0, SUMMARY_MAX_SENTENCES - (Number(st.turnSpokenSentences) || 0));
        if (remSentences <= 0 || remChars < 45) {
          st.turnExhausted = true;
          markAllSentencesSeen(cand.text);
          return;
        }
        const isFirstOfTurn = (Number(st.turnSpokenChars) || 0) === 0;
        const { text: unspoken, sentences } = extractUnspokenSpeech(cand.text, remChars, {
          maxSentences: remSentences,
          allowClauseTrim: isFirstOfTurn || (Number(st.turnSpokenChars) || 0) < 110,
        });
        if (unspoken && unspoken !== st.lastText) {
          st.lastText = unspoken;
          st.turnSpokenChars = (Number(st.turnSpokenChars) || 0) + unspoken.length;
          st.turnSpokenSentences = (Number(st.turnSpokenSentences) || 0) + Math.max(1, sentences.length);
          st.turnLastSpokenAt = Date.now();
          st.turnSpokenBy = 'stop';
          st.turnExhausted = true;
          for (const s of sentences) markSpokenVoiceNorm(s);
          markSpokenVoiceNorm(unspoken);
          enqueueFairySpeech(unspoken, { isConversationReply: true, replaceQueue: isFirstOfTurn }).catch(() => {});
        }
        return;
      }

      const { text: unspoken, sentences } = extractUnspokenSpeech(cand.text, 360);
      if (unspoken && unspoken !== st.lastText) {
        st.lastText = unspoken;
        for (const s of sentences) markSpokenVoiceNorm(s);
        markSpokenVoiceNorm(unspoken);
        enqueueFairySpeech(unspoken, { isConversationReply: true }).catch(() => {});
      }
    }, 30);
  }
}

function scheduleNextUiaPoll(delayMs = 350) {
  if (IS_SMOKE_TEST || IS_SELF_TEST || (!IS_WIN && !IS_MAC)) return;
  clearTimeout(uiaPollTimer);
  uiaPollTimer = setTimeout(pollLiveVoiceSubtitle, delayMs);
}

function readMacVoiceSubtitle() {
  return new Promise((resolve) => {
    const script = `
      tell application "System Events"
        if not (exists process "Antigravity") then return "NO_PROC"
        tell process "Antigravity"
          if (count of windows) is 0 then return "NO_WIN"
          set endBtn to missing value
          try
            set endBtn to first button of entire contents of window 1 whose name is "End" or name is "End voice mode" or name is "Stop voice mode"
          end try
          if endBtn is missing value then return "CLOSED"
          set endPos to position of endBtn
          set endSize to size of endBtn
          set headerBottom to (item 2 of endPos) + (item 2 of endSize)
          set outText to ""
          try
            set txtElems to (every static text of entire contents of window 1)
            repeat with st in txtElems
              set p to position of st
              if (item 2 of p) >= (headerBottom - 4) and (item 2 of p) <= (headerBottom + 240) then
                set v to (value of st) as text
                if length of v > 0 then
                  if outText is "" then
                    set outText to v
                  else
                    set outText to outText & " " & v
                  end if
                end if
              end if
            end repeat
          end try
          return "OPEN:" & outText
        end tell
      end tell`;
    execFile('osascript', ['-e', script], { timeout: 900 }, (err, stdout) => {
      if (err) {
        resolve({ ok: false, error: 'mac_accessibility_or_timeout' });
        return;
      }
      const raw = String(stdout || '').trim();
      if (raw === 'NO_PROC' || raw === 'NO_WIN') {
        resolve({ ok: false, error: 'window_not_found' });
        return;
      }
      if (!raw.startsWith('OPEN:')) {
        resolve({ ok: true, voiceOpen: false, subtitle: '' });
        return;
      }
      resolve({ ok: true, voiceOpen: true, timer: '', subtitle: raw.slice(5).trim() });
    });
  });
}

async function pollLiveVoiceSubtitle() {
  if (IS_SMOKE_TEST || IS_SELF_TEST || (!IS_WIN && !IS_MAC)) return;
  if (uiaPollInFlight) {
    scheduleNextUiaPoll(350);
    return;
  }
  if (IS_WIN && (!voiceWorkerReady || voicePending.size > 0)) {
    scheduleNextUiaPoll(voicePending.size > 0 ? 80 : 800);
    return;
  }

  uiaPollInFlight = true;
  let nextDelay = IS_MAC ? 1200 : 700;
  try {
    const res = IS_MAC
      ? await readMacVoiceSubtitle()
      : await sendVoiceWorkerCommand(
          'READ_VOICE_SUBTITLE',
          { muteAg: false },
          900
        );
    const now = Date.now();
    if (!res || !res.ok) {
      nextDelay = res?.error === 'mac_accessibility_or_timeout' ? 3000 : res?.error === 'window_not_found' ? 2000 : 1000;
    } else if (!res.voiceOpen) {
      if (agVoiceModeOpen || lastAppliedAgMute === true) {
        agVoiceModeOpen = false;
        syncAntigravityMuteState(false);
      }
      const wasOpen = Boolean(liveUiaSubtitle?.voiceOpen);
      if (wasOpen) {
        liveUiaSubtitle = null;
        pushStateToRenderer();
      }
      nextDelay = IS_MAC ? 1200 : 700;
    } else {
      if (!agVoiceModeOpen) {
        agVoiceModeOpen = true;
        syncAntigravityMuteState(false);
      }
      nextDelay = IS_MAC ? 500 : 350;
      const rawSub = String(res.subtitle || '').replace(/\s+/g, ' ').trim();
      if (liveUiaSubtitle) {
        liveUiaSubtitle.lastSeenAt = now;
        liveUiaSubtitle.voiceOpen = true;
      } else {
        liveUiaSubtitle = {
          seq: uiaSubSeq,
          voiceOpen: true,
          text: '',
          timer: String(res.timer || ''),
          updatedAt: 0,
          lastSeenAt: now,
          complete: false,
        };
      }

      if (rawSub && rawSub !== uiaCommittedText) {
        const rawBlocks = Array.isArray(res.blocks) && res.blocks.length ? res.blocks : [rawSub];
        const aiDeltaSentences = [];
        for (const blk of rawBlocks) {
          const cleanBlk = String(blk || '').replace(/\s+/g, ' ').trim();
          if (!cleanBlk) continue;
          const matches = Array.from(cleanBlk.matchAll(/[^.!?…]+[.!?…]["”']?/g));
          for (const m of matches) {
            const sent = String(m[0] || '').trim();
            if (!sent) continue;
            const norm = normalizeSpeechKey(sent);
            if (!norm || norm.length < 4 || uiaSeenNorms.has(norm)) continue;
            uiaSeenNorms.add(norm);
            if (uiaSeenNorms.size > 80) {
              const oldest = uiaSeenNorms.values().next().value;
              if (oldest !== undefined) uiaSeenNorms.delete(oldest);
            }
            if (isAssistantVoiceSubtitle(sent)) {
              aiDeltaSentences.push(sent);
            }
          }
        }
        uiaCommittedText = rawSub;
        if (aiDeltaSentences.length > 0) {
          const deltaText = aiDeltaSentences.join(' ');
          uiaSubSeq += 1;
          liveUiaSubtitle = {
            seq: uiaSubSeq,
            voiceOpen: true,
            text: deltaText,
            fullText: rawSub,
            timer: String(res.timer || ''),
            updatedAt: now,
            lastSeenAt: now,
            complete: true,
            source: 'uia',
          };
          pushStateToRenderer();
        }
      }
    }
  } catch {
    nextDelay = 1000;
  } finally {
    uiaPollInFlight = false;
    scheduleNextUiaPoll(nextDelay);
  }
}

function stopPomodoro(silent = false) {
  if (pomodoroTimer) {
    clearInterval(pomodoroTimer);
    pomodoroTimer = null;
  }
  const wasActive = pomodoroState.active;
  pomodoroState = { ...pomodoroState, active: false, startedAt: 0, endsAt: 0, remainingSec: 0 };
  if (!silent) pushStateToRenderer();
  return wasActive;
}

function startPomodoro(minutes = 25) {
  stopPomodoro(true);
  const mins = Math.max(1, Math.min(120, Math.round(Number(minutes) || 25)));
  const now = Date.now();
  const endsAt = now + mins * 60_000;
  pomodoroState = { active: true, startedAt: now, endsAt, remainingSec: mins * 60, durationMin: mins };
  pushStateToRenderer();
  pomodoroTimer = setInterval(() => {
    const rem = Math.max(0, Math.ceil((pomodoroState.endsAt - Date.now()) / 1000));
    pomodoroState = { ...pomodoroState, remainingSec: rem };
    pushStateToRenderer();
    if (rem <= 0) {
      stopPomodoro(true);
      butler.recordPomodoroCompleted();
      const quip = `— Ting~ Hết ${mins} phút tập trung rồi, Master. Đề xuất: đứng dậy uống nước và thư giãn mắt hai phút nhé.`;
      emitEvent('fairy:butler-event', {
        kind: 'pomodoro-done',
        mood: 'done',
        quip,
      });
      if (ttsEnabled && !IS_SMOKE_TEST) enqueueFairySpeech(quip).catch(() => {});
      pushStateToRenderer();
    }
  }, 1000);
  return pomodoroState;
}

function readMacForegroundApp() {
  return new Promise((resolve) => {
    const script = `
      tell application "System Events"
        set p to first application process whose frontmost is true
        set pname to name of p
        set wtitle to ""
        try
          if (count of windows of p) > 0 then set wtitle to name of window 1 of p
        end try
        return pname & "\t" & wtitle
      end tell`;
    execFile('osascript', ['-e', script], { timeout: 800 }, (err, stdout) => {
      if (err) {
        resolve({ ok: false });
        return;
      }
      const [processName = '', windowTitle = ''] = String(stdout || '').trim().split('\t');
      resolve({ ok: true, process: processName, title: windowTitle });
    });
  });
}

async function pollActiveApp() {
  if (IS_SMOKE_TEST || IS_SELF_TEST || (!IS_WIN && !IS_MAC)) return;
  if (!peerSync.hasLocalAny()) return;
  try {
    let raw = null;
    if (IS_WIN) {
      if (!voiceWorkerReady || voicePending.size > 0) return;
      raw = await sendVoiceWorkerCommand('GET_FOREGROUND_APP', {}, 1200);
    } else {
      raw = await readMacForegroundApp();
    }
    if (!raw || !raw.ok) return;
    const proc = String(raw.process || '').trim();
    const title = String(raw.title || '').trim();
    if (!proc || /fairy iii/i.test(title) || (/^(electron|fairy-desktop)$/i.test(proc) && (!title || /fairy/i.test(title)))) {
      return;
    }
    const info = classifyForegroundApp(proc, title);
    currentActiveApp = info;
    const now = Date.now();
    if (now - lastObservedAppAt >= 30_000) {
      lastObservedAppAt = now;
      butler.recordObservedApp(info.appName);
      butler.saveMemory();
    }
    const snap = readSnapshot();
    companion.onForegroundAppObserved(info, snap, overlayPhase);
    pushStateToRenderer();
  } catch {
    // Ignore transient foreground app probe error.
  }
}

function pollProactiveAlerts() {
  if (IS_SMOKE_TEST || IS_SELF_TEST || overlayPhase !== 'dock' || !peerSync.hasLocalAny()) return;
  const snap = readSnapshot();
  if (snap.voiceActive) return;
  const tokenUsage = snap.butler?.tokenUsage || getCachedTokenUsage(snap.conversationId, false);
  const idleMs = Date.now() - lastUserActivityAt;
  const alert = butler.evaluateProactiveAlert({ tokenUsage, idleMs }) || companion.evaluateExtraAlerts(snap, overlayPhase);
  if (!alert) return;
  emitEvent('fairy:butler-event', { ...alert, source: 'proactive' });
  if (ttsEnabled && alert.speakText && !IS_SMOKE_TEST && butler.loadMemory().preferences.chatterLevel !== 'quiet') {
    enqueueFairySpeech(alert.speakText).catch(() => {});
  }
}

function isReadableClipboardCandidate(raw, cleaned) {
  const s = String(raw || '').trim();
  if (!cleaned || cleaned.replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length < 18) return false;
  if (/^https?:\/\/\S+$/i.test(s)) return false;
  if (/^(?:[A-Za-z]:\\|\/)[^\r\n]+$/.test(s)) return false;
  return true;
}

function handleClipboardTextChange(txt) {
  if (!peerSync.hasLocalAny()) return;
  const prefs = butler.loadMemory().preferences;
  if (!prefs.clipboardWatch) return;
  if (!txt || txt === lastSeenClipboardText) return;
  lastSeenClipboardText = txt;
  const cleaned = cleanTextForSpeech(txt);
  if (!isReadableClipboardCandidate(txt, cleaned)) return;
  butler.recordClipboardRead();
  emitEvent('fairy:butler-event', {
    kind: 'clipboard',
    mood: 'comforting',
    quip: `📋 Đọc Clipboard: ${cleaned}`,
  });
  if (!IS_SMOKE_TEST && !IS_SELF_TEST) {
    enqueueFairySpeech(cleaned).catch(() => {});
  }
}

function pollClipboardWatcher() {
  if (IS_SMOKE_TEST || IS_SELF_TEST || USE_RUST_CLIPBOARD) return;
  const prefs = butler.loadMemory().preferences;
  if (!prefs.clipboardWatch) return;
  const txt = readClipboardText();
  handleClipboardTextChange(txt);
}

function startButlerMonitors() {
  if (IS_SMOKE_TEST || IS_SELF_TEST) return;
  companion.startHardwareTimer();
  if (!activeAppTimer) {
    activeAppTimer = setInterval(pollActiveApp, 3000);
  }
  if (!alertTimer) {
    alertTimer = setInterval(pollProactiveAlerts, 30_000);
  }
  if (!clipboardTimer && !USE_RUST_CLIPBOARD) {
    lastSeenClipboardText = readClipboardText();
    clipboardTimer = setInterval(pollClipboardWatcher, 650);
  }
}

function scheduleLazyTtsWarmup(delayMs = 1500) {
  if (
    IS_SMOKE_TEST ||
    IS_SELF_TEST ||
    ttsWorker ||
    !ttsEnabled ||
    !peerSync.hasLocalAny() ||
    peerSync.shouldUseRemoteTts()
  ) return;
  if (delayMs <= 0) {
    if (lazyTtsTimer) {
      clearTimeout(lazyTtsTimer);
      lazyTtsTimer = null;
    }
    startTtsWorker();
    return;
  }
  if (lazyTtsTimer) return;
  lazyTtsTimer = setTimeout(() => {
    lazyTtsTimer = null;
    if (ttsEnabled && !ttsWorker && !IS_SMOKE_TEST && !IS_SELF_TEST) {
      startTtsWorker();
    }
  }, delayMs);
}

function activateBackgroundWorkers() {
  if (backgroundActivated || IS_SMOKE_TEST || IS_SELF_TEST) return;
  backgroundActivated = true;
  if (backgroundFallbackTimer) {
    clearTimeout(backgroundFallbackTimer);
    backgroundFallbackTimer = null;
  }
  butler.recordSessionStart();
  startTelemetryWatcher();
  startVoiceWorker();
  scheduleNextUiaPoll(900);
  startButlerMonitors();
  peerSync.start();
  pushStateToRenderer();
}

function resolveBestWorkspacePath(snap) {
  const mem = butler.loadMemory();
  const candidates = [
    ...(Array.isArray(snap?.workspaceUris) ? snap.workspaceUris : []),
    snap?.cwd || '',
    ...(mem.knownWorkspaces || []).map((w) => w.path),
    join(APP_DATA_DIR, 'scratch'),
  ];
  for (const c of candidates) {
    let p = String(c || '').trim();
    if (!p) continue;
    if (/^file:\/\//i.test(p)) {
      try {
        p = fileURLToPath(p);
      } catch {
        continue;
      }
    }
    if (existsSync(p)) return p;
  }
  return '';
}

async function executeButlerAction(req = {}) {
  lastUserActivityAt = Date.now();
  const action = String(req?.action || '').trim();
  const snap = readSnapshot();

  if (action === 'run-command-text') {
    const parsed = parseButlerCommand(req?.text || '');
    if (parsed.type === 'noop') return { ok: false, error: 'empty_command' };
    if (parsed.type === 'send-antigravity') {
      const res = await executeHybridAction({
        action: 'send-message',
        conversationId: req?.conversationId || snap.conversationId || '',
        message: parsed.message,
      });
      return {
        ok: Boolean(res?.ok),
        kind: 'command',
        mood: 'working',
        quip: res?.executedDirect
          ? '— Ting~ Đã chuyển tiếp sang phiên Antigravity cho Master.'
          : '— Đã đẩy lệnh vào Antigravity Hybrid Bridge.',
        hybrid: res,
      };
    }
    if (parsed.type === 'help') {
      return {
        ok: true,
        kind: 'help',
        mood: 'smug',
        quip:
          'LỆNH TỨC THÌ H.D.D:\n' +
          '• "báo cáo" | "điện năng" | "phần cứng" | "git"\n' +
          '• "đổi youkai" / "đổi fairy" | "độ đồng bộ"\n' +
          '• "bật/tắt song ai" | "song đấu"\n' +
          '• "tung xu" | "chọn <A> hay <B>" | "nghỉ mắt"\n' +
          '• "đọc clipboard" | "bật/tắt tự đọc"\n' +
          '• "pomodoro 25" | "ghi nhớ <nội dung>"\n' +
          '• "mở chatgpt/claude/gemini/github" | "antigravity: <câu hỏi>"',
      };
    }
    if (parsed.type === 'unknown') {
      return {
        ok: true,
        kind: 'hint',
        mood: 'idle',
        quip: '— Chế độ Tức thì chuyên lệnh hệ thống, đọc Clipboard và mở nhanh công cụ. Gõ "help" để xem lệnh, hoặc bấm badge chuyển về AGY để chat với Antigravity.',
      };
    }
    return executeButlerAction({ ...parsed, action: parsed.type, speak: req?.speak, clipboardText: req?.clipboardText });
  }

  const peerRes = await handlePeerAction(action, req);
  if (peerRes) return peerRes;

  const companionRes = await companion.executeCompanionAction(action, req, snap);
  if (companionRes) return companionRes;

  if (action === 'briefing-now') {
    if (req?.auto && !peerSync.hasLocalAny()) {
      return { ok: true, kind: 'briefing', skippedStandby: true, quip: '', speechText: '' };
    }
    const usage = getCachedTokenUsage(snap.conversationId, true);
    const hw = companion.getHardwareVitals() || (await companion.sampleHardware());
    const briefing = butler.generateSessionBriefing({
      activeConvId: snap.conversationId,
      cwd: snap.cwd || '',
      workspaceUris: snap.workspaceUris || [],
      tokenUsage: usage,
      hardware: hw,
    });
    const shouldSpeak = req?.speak !== false && ttsEnabled && !IS_SMOKE_TEST && !(req?.auto && snap.voiceActive);
    if (shouldSpeak && briefing.speechText) {
      enqueueFairySpeech(briefing.speechText).catch(() => {});
    }
    pushStateToRenderer();
    return {
      ok: true,
      kind: 'briefing',
      mood: usage.budgetPct >= 90 ? 'alert' : 'smug',
      quip: briefing.cardText,
      speechText: briefing.speechText,
      repos: briefing.repos,
    };
  }

  if (action === 'power-report') {
    const usage = getCachedTokenUsage(snap.conversationId, true);
    const modelsLine = usage.topModels.length
      ? usage.topModels.map((m) => `${m.label}: ${formatCompactTokens(m.uncached)}`).join(' · ')
      : 'Chưa có lượt gọi model nào hôm nay';
    const card =
      `ĐIỆN NĂNG HDD (${usage.billLabel})\n` +
      `• Hôm nay: ${formatCompactTokens(usage.todayUncached)} / ${formatCompactTokens(usage.budgetTokens)} (${usage.budgetPct}%)\n` +
      `• Cache đọc: ${formatCompactTokens(usage.todayCacheRead)} · Phiên này: ${formatCompactTokens(usage.sessionUncached)}\n` +
      `• Mô hình: ${modelsLine}\n` +
      `• Lưu ý: Số liệu token thực tế từ log cục bộ so với Định mức HDD tự đặt.`;
    const speechText = `Ghi nhận dữ liệu: Hôm nay hệ thống đã dùng ${formatCompactTokens(usage.todayUncached)} token mới, đạt ${usage.budgetPct}% định mức Điện năng HDD.`;
    if (req?.speak && ttsEnabled && !IS_SMOKE_TEST && !snap.voiceActive) {
      enqueueFairySpeech(speechText).catch(() => {});
    }
    return { ok: true, kind: 'power-report', mood: usage.budgetPct >= 90 ? 'alert' : 'smug', quip: card, tokenUsage: usage };
  }

  if (action === 'read-clipboard') {
    const rawClip = readClipboardText(req?.clipboardText);
    lastSeenClipboardText = rawClip;
    const cleaned = cleanTextForSpeech(rawClip);
    if (!cleaned) {
      return {
        ok: false,
        kind: 'clipboard',
        mood: 'idle',
        quip: 'Clipboard hiện đang trống hoặc không có văn bản đọc được, thưa Master.',
      };
    }
    butler.recordClipboardRead();
    if (!IS_SMOKE_TEST) {
      enqueueFairySpeech(cleaned).catch(() => {});
    }
    pushStateToRenderer();
    return {
      ok: true,
      kind: 'clipboard',
      mood: 'comforting',
      quip: `📋 Đang đọc Clipboard: ${cleaned}`,
      speechText: cleaned,
    };
  }

  if (action === 'toggle-clipboard-watch') {
    const cur = Boolean(butler.loadMemory().preferences.clipboardWatch);
    const next = typeof req?.enabled === 'boolean' ? req.enabled : !cur;
    if (typeof req?.clipboardText === 'string') {
      lastSeenClipboardText = req.clipboardText;
    } else if (!USE_RUST_CLIPBOARD) {
      lastSeenClipboardText = readClipboardText();
    }
    butler.updatePrefs({ clipboardWatch: next });
    pushStateToRenderer();
    return {
      ok: true,
      kind: 'clipboard-watch',
      clipboardWatch: next,
      mood: next ? 'smug' : 'idle',
      quip: next
        ? '— Đã bật Tự đọc Clipboard. Bất cứ đoạn văn bản nào Master copy từ trình duyệt hay ChatGPT/Claude sẽ được tôi đọc ngay.'
        : '— Đã tắt chế độ Tự đọc Clipboard, Master.',
    };
  }

  if (action === 'open-workspace') {
    const targetPath = resolveBestWorkspacePath(snap);
    if (!targetPath) {
      return { ok: false, mood: 'alert', quip: 'Chưa tìm thấy thư mục dự án nào trong Bộ nhớ HDD.' };
    }
    const err = await openPathNative(targetPath);
    if (err) {
      return { ok: false, mood: 'alert', quip: `Không mở được thư mục: ${err}` };
    }
    return { ok: true, kind: 'workspace', path: targetPath, mood: 'done', quip: `📂 Đã mở thư mục: ${targetPath}` };
  }

  if (action === 'git-status') {
    const repos = butler.collectGitStatus({ cwd: snap.cwd || '', workspaceUris: snap.workspaceUris || [] });
    if (!repos.length) {
      return { ok: true, kind: 'git', repos: [], mood: 'idle', quip: 'Chưa phát hiện kho Git nào trong danh sách HDD.' };
    }
    const text = repos
      .map((r) => `🌿 ${r.name} [${r.branch}]: ${r.dirtyCount === 0 ? 'sạch' : `${r.dirtyCount} thay đổi`}${r.ahead ? ` · ↑${r.ahead}` : ''}`)
      .join('\n');
    return { ok: true, kind: 'git', repos, mood: repos.some((r) => r.dirtyCount > 0) ? 'working' : 'done', quip: text };
  }

  if (action === 'pomodoro-start') {
    const mins = Math.max(1, Math.min(120, Math.round(Number(req?.minutes) || 25)));
    const pomo = startPomodoro(mins);
    const quip = `⏱ Đã đặt đồng hồ tập trung ${mins} phút. Mời Master làm việc — đừng để tôi bắt gặp ngài xao nhãng.`;
    if (ttsEnabled && !IS_SMOKE_TEST && !snap.voiceActive) enqueueFairySpeech(quip).catch(() => {});
    return { ok: true, kind: 'pomodoro', pomodoro: pomo, mood: 'working', quip };
  }

  if (action === 'pomodoro-stop') {
    const had = stopPomodoro(false);
    return {
      ok: true,
      kind: 'pomodoro',
      mood: 'idle',
      quip: had ? '⏱ Đã hủy đồng hồ Pomodoro, Master.' : 'Hiện không có bộ đếm Pomodoro nào đang chạy.',
    };
  }

  if (action === 'open-external') {
    let parsedUrl;
    try {
      parsedUrl = new URL(String(req?.url || ''));
    } catch {
      return { ok: false, mood: 'alert', quip: 'Đường dẫn không hợp lệ.' };
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return { ok: false, mood: 'alert', quip: 'Hệ thống HDD chỉ cho phép mở liên kết HTTP/HTTPS an toàn.' };
    }
    await openExternalNative(parsedUrl.toString());
    return {
      ok: true,
      kind: 'external',
      url: parsedUrl.toString(),
      mood: 'done',
      quip: `🌐 Đã mở ${req?.label || parsedUrl.hostname} trên trình duyệt mặc định cho Master.`,
    };
  }

  if (action === 'focus-antigravity') {
    const res = await triggerAntigravityVoice({ mode: 'focus-chat' });
    return {
      ok: Boolean(res?.ok),
      kind: 'focus',
      mood: res?.ok ? 'done' : 'alert',
      quip: res?.ok ? '— Đã đưa Antigravity lên tiền cảnh cho Master.' : 'Không tìm thấy cửa sổ Antigravity đang mở.',
    };
  }

  if (action === 'replay-boot') {
    dispatchControlCommand('replay-boot');
    return { ok: true, kind: 'boot', mood: 'smug', quip: '— Khởi chạy lại trình tự HDD.' };
  }

  if (action === 'memory-add-note') {
    const note = butler.addPinnedNote(req?.text || '');
    if (!note) return { ok: false, mood: 'alert', quip: 'Nội dung ghi chú trống.' };
    pushStateToRenderer();
    return { ok: true, kind: 'memory', note, mood: 'done', quip: `📌 Đã lưu vào Bộ nhớ HDD: "${note.text}"` };
  }

  if (action === 'memory-remove-note') {
    butler.removePinnedNote(String(req?.id || ''));
    pushStateToRenderer();
    return { ok: true, kind: 'memory' };
  }

  if (action === 'memory-clear-notes') {
    butler.clearPinnedNotes();
    pushStateToRenderer();
    return { ok: true, kind: 'memory', mood: 'done', quip: '📌 Đã dọn sạch toàn bộ ghi chú HDD.' };
  }

  if (action === 'memory-list' || action === 'memory-get') {
    const mem = butler.loadMemory();
    const notes = mem.pinnedNotes || [];
    const lines = notes.length
      ? notes.map((n, i) => `${i + 1}. ${n.text}`).join('\n')
      : 'Chưa có ghi chú nào. Gõ "ghi nhớ <nội dung>" để lưu.';
    return {
      ok: true,
      kind: 'memory',
      mood: 'idle',
      quip: `BỘ NHỚ H.D.D (${mem.stats.totalSessions || 1} phiên · ${mem.stats.pomodorosCompleted || 0} Pomodoro)\n${lines}`,
      butler: buildButlerSnapshotField(snap.conversationId, false),
    };
  }

  if (action === 'set-assistant-mode') {
    const mode = req?.mode === 'instant' ? 'instant' : 'antigravity';
    butler.updatePrefs({ assistantMode: mode });
    pushStateToRenderer();
    return { ok: true, kind: 'mode', assistantMode: mode };
  }

  return { ok: false, error: 'unknown_butler_action' };
}

async function shutdownEngine() {
  peerSync.stop();
  companion.stopHardwareTimer();
  if (IS_WIN && !IS_SMOKE_TEST && voiceWorkerReady && voiceWorker && voiceWorker.stdin && !voiceWorker.killed) {
    await Promise.race([
      sendVoiceWorkerCommand('UNMUTE_ANTIGRAVITY', {}, 350),
      new Promise((resolve) => setTimeout(resolve, 350)),
    ]);
  }
  clearInterval(pollTimer);
  clearInterval(activeAppTimer);
  clearInterval(alertTimer);
  clearInterval(clipboardTimer);
  clearInterval(pomodoroTimer);
  clearTimeout(uiaPollTimer);
  clearTimeout(voiceDebounceTimer);
  clearTimeout(vcDebounceTimer);
  clearTimeout(stopDebounceTimer);
  clearTimeout(backgroundFallbackTimer);
  clearTimeout(lazyTtsTimer);

  if (ttsWorker) {
    try { ttsWorker.kill(); } catch {}
    ttsWorker = null;
  }
  if (voiceWorker) {
    try { voiceWorker.kill(); } catch {}
    voiceWorker = null;
  }
  if (stateWatcher) {
    try { stateWatcher.close(); } catch {}
    stateWatcher = null;
  }
  if (voiceWatcher) {
    try { voiceWatcher.close(); } catch {}
    voiceWatcher = null;
  }
  if (transcriptWatcher) {
    try { transcriptWatcher.close(); } catch {}
    transcriptWatcher = null;
  }
  return { ok: true };
}

async function dispatchRpcMethod(method, params = {}) {
  switch (method) {
    case 'getState':
      return readSnapshot();
    case 'setTtsEnabled': {
      ttsEnabled = Boolean(params?.enabled);
      if (ttsEnabled && overlayPhase === 'dock' && !IS_SMOKE_TEST) {
        scheduleLazyTtsWarmup();
      }
      syncAntigravityMuteState(true);
      return { ok: true, ttsEnabled };
    }
    case 'setAutoMute': {
      autoMuteAntigravity = Boolean(params?.enabled);
      syncAntigravityMuteState(true);
      return { ok: true, autoMuteAntigravity };
    }
    case 'speakText': {
      const prev = ttsEnabled;
      ttsEnabled = true;
      const res = await enqueueFairySpeech(String(params?.text || ''), { persona: params?.persona });
      ttsEnabled = prev;
      return res;
    }
    case 'triggerVoice':
      return triggerAntigravityVoice(params || {});
    case 'hybridAction':
      return executeHybridAction(params || {});
    case 'butlerAction':
      return executeButlerAction(params || {});
    case 'setButlerPrefs': {
      const prevClip = Boolean(butler.loadMemory().preferences.clipboardWatch);
      const prefs = butler.updatePrefs(params || {});
      if (!prevClip && prefs.clipboardWatch) {
        lastSeenClipboardText = typeof params?.clipboardText === 'string'
          ? params.clipboardText
          : readClipboardText();
      }
      if (params && params.dailyTokenBudget !== undefined) {
        lastTokenScanAt = 0;
      }
      if (params && params.peerSync) {
        peerSync.reconfigure();
      }
      pushStateToRenderer();
      return prefs;
    }
    case 'hookPush':
      return handleHookPushPayload(params || {});
    case 'localCmd':
      return handleLocalCmdPayload(params || {});
    case 'uiPhase': {
      const nextPhase = String(params?.phase || 'dock');
      overlayPhase = nextPhase === 'boot' || nextPhase === 'greet' ? nextPhase : 'dock';
      if (overlayPhase === 'dock') {
        activateBackgroundWorkers();
        scheduleLazyTtsWarmup(0);
      }
      return { ok: true, phase: overlayPhase, backgroundActivated };
    }
    case 'clipboardUpdate': {
      if (typeof params?.text === 'string') {
        handleClipboardTextChange(params.text);
      }
      return { ok: true };
    }
    case 'shutdown':
      return shutdownEngine();
    default:
      throw new Error(`unknown_method:${method}`);
  }
}

if (IS_SELF_TEST) {
  const snap = readSnapshot();
  const report = {
    ok: Boolean(snap && typeof snap === 'object' && snap.butler && snap.butler.tokenUsage),
    mood: snap?.mood || '',
    ttsWorkerSpawned: Boolean(ttsWorker),
    voiceWorkerSpawned: Boolean(voiceWorker),
    backgroundActivated,
  };
  process.stdout.write(`${JSON.stringify(report)}\n`);
  if (!report.ok || report.ttsWorkerSpawned || report.voiceWorkerSpawned) {
    process.exit(1);
  }
  process.stdout.write('FAIRY_ENGINE_SELF_TEST_OK\n');
  process.exit(0);
} else if (require.main !== module && process.env.FAIRY_TEST_EXPORT === '1') {
  module.exports = {
    SUMMARY_MAX_CHARS,
    SUMMARY_MAX_SENTENCES,
    butler,
    isSpeechSummaryOnly,
    trimAtClauseBoundary,
    buildSpeechSummaryFromModel,
    stripSpeechMarkdown,
    cleanTextForSpeech,
    extractUnspokenSpeech,
    getConvSpokenState,
    resetConvTurnBudget,
    syncConvTurnBudget,
    markAllSentencesSeen,
    dispatchVoiceCandidate,
    scheduleSpeechFromSnapshot,
    getVoiceCandidate,
    getVcCandidate,
    getStopCandidate,
    registerKnownUserSpeech,
    __setTestHooks: ({ onEnqueueSpeech, snapshotProvider, resetBaseline } = {}) => {
      if (typeof onEnqueueSpeech === 'function') {
        global.__fairyTestEnqueueHook = onEnqueueSpeech;
      } else if (onEnqueueSpeech === null) {
        delete global.__fairyTestEnqueueHook;
      }
      if (typeof snapshotProvider === 'function') {
        global.__fairyTestSnapshotProvider = snapshotProvider;
      } else if (snapshotProvider === null) {
        delete global.__fairyTestSnapshotProvider;
      }
      if (resetBaseline) {
        ttsBaselineReady = true;
        spokenStateByConv.clear();
        spokenVoiceKeys.clear();
        spokenVoiceNorms.clear();
      }
    },
  };
} else {
  if (!IS_SMOKE_TEST) {
    // Khởi động peerSync ngay lập tức để Satellite xác định standby trước khi UI Boot Intro chạy.
    peerSync.start();
    // Pre-warm ngầm VieNeu-TTS + Seed-VC 44.1kHz ngay từ lúc Boot/Greet để câu thoại đầu tiên luôn dùng giọng mới.
    if (peerSync.hasLocalAny() && !peerSync.shouldUseRemoteTts()) {
      scheduleLazyTtsWarmup(1500);
    }
    // Fallback kích hoạt nền sau 2s phòng trường hợp UI bỏ qua giai đoạn boot hoặc cần đọc telemetry sớm.
    backgroundFallbackTimer = setTimeout(() => {
      activateBackgroundWorkers();
    }, 2000);
  }

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      return;
    }
    const id = req?.id;
    const method = String(req?.method || '');
    const params = req?.params || {};
    try {
      const result = await dispatchRpcMethod(method, params);
      if (id !== undefined && id !== null) {
        process.stdout.write(`${JSON.stringify({ id, ok: true, result })}\n`);
      }
      if (method === 'shutdown') {
        setTimeout(() => process.exit(0), 20);
      }
    } catch (err) {
      if (id !== undefined && id !== null) {
        process.stdout.write(`${JSON.stringify({ id, ok: false, error: err?.message || 'engine_error' })}\n`);
      }
    }
  });
  rl.on('close', () => {
    shutdownEngine().finally(() => process.exit(0));
  });
  process.stdout.write(`${JSON.stringify({ event: 'engine:ready', payload: { pid: process.pid } })}\n`);
}
