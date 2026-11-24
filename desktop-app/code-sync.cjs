/**
 * Fairy III · H.D.D Bidirectional Code Hot-Sync & Safety Validator
 * Zero external dependencies: validates syntax before writing, watches allowlisted
 * source files, and computes manifest diffs for PC Hub <-> MacBook Satellite auto-update.
 */
'use strict';

const { execFile } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  utimesSync,
  watch,
  writeFileSync,
} = require('node:fs');
const os = require('node:os');
const { extname, join, resolve, sep } = require('node:path');

const MAX_SYNC_FILE_BYTES = 2 * 1024 * 1024;
const WATCH_SUBDIRS = [
  'desktop-app',
  'desktop-app/renderer',
  'desktop-app-tauri/src-tauri/src',
];

const RE_DESKTOP_TOP = /^desktop-app\/[A-Za-z0-9._-]+\.(cjs|mjs|js|json)$/;
const RE_RENDERER = /^desktop-app\/renderer\/[A-Za-z0-9._-]+\.(html|css|js|svg|json)$/;
const RE_TAURI_SRC = /^desktop-app-tauri\/src-tauri\/src\/[A-Za-z0-9._-]+\.(rs|js)$/;

function normalizeRelPath(rawPath) {
  return String(rawPath || '').trim().replace(/\\/g, '/');
}

function isAllowedSyncRelPath(rawPath) {
  const norm = normalizeRelPath(rawPath);
  if (!norm || norm.startsWith('/') || norm.includes('..') || norm.includes('\0')) {
    return false;
  }
  if (norm === 'desktop-app/package-lock.json' || norm.includes('.hddsync.')) {
    return false;
  }
  return RE_DESKTOP_TOP.test(norm) || RE_RENDERER.test(norm) || RE_TAURI_SRC.test(norm);
}

function classifySyncRelPath(rawPath) {
  const norm = normalizeRelPath(rawPath);
  if (norm.startsWith('desktop-app/renderer/')) return 'renderer';
  if (norm.startsWith('desktop-app-tauri/src-tauri/src/')) return 'native';
  return 'engine';
}

function resolveSafeSyncPath(repoRoot, rawPath) {
  const norm = normalizeRelPath(rawPath);
  if (!repoRoot || !isAllowedSyncRelPath(norm)) return '';
  const root = resolve(repoRoot);
  const full = resolve(root, ...norm.split('/'));
  if (!full.startsWith(`${root}${sep}`)) return '';
  return full;
}

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function scanSyncManifest(repoRoot) {
  const files = [];
  if (!repoRoot) {
    return { revisionHash: '000000000000', fileCount: 0, generatedAt: Date.now(), files };
  }
  const root = resolve(repoRoot);
  for (const subdir of WATCH_SUBDIRS) {
    const absDir = join(root, ...subdir.split('/'));
    if (!existsSync(absDir)) continue;
    let names = [];
    try {
      names = readdirSync(absDir);
    } catch {
      continue;
    }
    for (const name of names) {
      const relPath = `${subdir}/${name}`;
      if (!isAllowedSyncRelPath(relPath)) continue;
      const absPath = join(absDir, name);
      try {
        const st = statSync(absPath);
        if (!st.isFile() || st.size > MAX_SYNC_FILE_BYTES) continue;
        const buf = readFileSync(absPath);
        files.push({
          relPath,
          sha256: sha256Hex(buf),
          size: buf.length,
          mtimeMs: Math.round(st.mtimeMs),
          kind: classifySyncRelPath(relPath),
        });
      } catch {
        // Ignore transient locked/removed files during scan.
      }
    }
  }
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));
  const digestSeed = files.map((f) => `${f.relPath}:${f.sha256}`).join('\n');
  const revisionHash = createHash('sha256').update(digestSeed, 'utf8').digest('hex').slice(0, 12);
  return {
    revisionHash,
    fileCount: files.length,
    generatedAt: Date.now(),
    files,
  };
}

function readSyncFilePayload(repoRoot, relPath) {
  const norm = normalizeRelPath(relPath);
  const absPath = resolveSafeSyncPath(repoRoot, norm);
  if (!absPath || !existsSync(absPath)) return null;
  try {
    const st = statSync(absPath);
    if (!st.isFile() || st.size > MAX_SYNC_FILE_BYTES) return null;
    const buf = readFileSync(absPath);
    return {
      relPath: norm,
      sha256: sha256Hex(buf),
      size: buf.length,
      mtimeMs: Math.round(st.mtimeMs),
      kind: classifySyncRelPath(norm),
      contentBase64: buf.toString('base64'),
    };
  } catch {
    return null;
  }
}

function validateSyncBuffer(buf, relPath) {
  return new Promise((resolveDone) => {
    const norm = normalizeRelPath(relPath);
    if (!Buffer.isBuffer(buf) || !isAllowedSyncRelPath(norm)) {
      resolveDone({ ok: false, error: 'invalid_target' });
      return;
    }
    if (buf.length === 0 || buf.length > MAX_SYNC_FILE_BYTES) {
      resolveDone({ ok: false, error: buf.length === 0 ? 'empty_file' : 'file_too_large' });
      return;
    }
    const ext = extname(norm).toLowerCase();
    if (ext === '.json') {
      try {
        JSON.parse(buf.toString('utf8'));
        resolveDone({ ok: true });
      } catch (err) {
        resolveDone({ ok: false, error: err?.message || 'invalid_json' });
      }
      return;
    }
    if (ext === '.js' || ext === '.cjs' || ext === '.mjs') {
      const tmpPath = join(
        os.tmpdir(),
        `fairy-sync-check-${process.pid}-${Date.now()}-${randomBytes(4).toString('hex')}${ext}`,
      );
      try {
        writeFileSync(tmpPath, buf);
      } catch (err) {
        resolveDone({ ok: false, error: err?.message || 'tmp_write_failed' });
        return;
      }
      execFile(
        process.execPath,
        ['--check', tmpPath],
        {
          timeout: 6000,
          env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        },
        (err, _stdout, stderr) => {
          try { unlinkSync(tmpPath); } catch {}
          if (err) {
            const detail = String(stderr || err.message || 'syntax_error').trim().split('\n').slice(0, 4).join(' | ');
            resolveDone({ ok: false, error: detail || 'syntax_error' });
          } else {
            resolveDone({ ok: true });
          }
        },
      );
      return;
    }
    resolveDone({ ok: true });
  });
}

function computeManifestDiff(localManifest, remoteManifest, opts = {}) {
  const skewMs = opts.skewMs !== undefined ? Number(opts.skewMs) : 2000;
  const forcePull = Boolean(opts.forcePull);
  const localMap = new Map();
  const remoteMap = new Map();
  for (const f of (localManifest?.files || [])) {
    if (f && isAllowedSyncRelPath(f.relPath)) localMap.set(f.relPath, f);
  }
  for (const f of (remoteManifest?.files || [])) {
    if (f && isAllowedSyncRelPath(f.relPath)) remoteMap.set(f.relPath, f);
  }

  const toPull = [];
  const toPush = [];
  for (const [relPath, rem] of remoteMap.entries()) {
    const loc = localMap.get(relPath);
    if (!loc || loc.sha256 !== rem.sha256) {
      if (forcePull || !loc || Number(rem.mtimeMs) > Number(loc.mtimeMs) + skewMs) {
        toPull.push(relPath);
      }
    }
  }
  for (const [relPath, loc] of localMap.entries()) {
    const rem = remoteMap.get(relPath);
    if (!rem || loc.sha256 !== rem.sha256) {
      if (!forcePull && (!rem || Number(loc.mtimeMs) > Number(rem.mtimeMs) + skewMs)) {
        toPush.push(relPath);
      }
    }
  }
  toPull.sort();
  toPush.sort();
  return { toPull, toPush };
}

async function applyIncomingSyncBundle(repoRoot, entries = [], opts = {}) {
  if (!repoRoot) return { ok: false, error: 'missing_repo_root', applied: [], skipped: [] };
  const list = Array.isArray(entries) ? entries : [];
  const backupDir = String(opts.backupDir || join(os.tmpdir(), 'fairy-hdd-sync-backup')).trim();

  const staged = [];
  const skipped = [];

  for (const entry of list) {
    const relPath = normalizeRelPath(entry?.relPath);
    const absPath = resolveSafeSyncPath(repoRoot, relPath);
    if (!absPath) {
      return {
        ok: false,
        error: 'path_not_allowed',
        failedPath: relPath || String(entry?.relPath || ''),
        applied: [],
        skipped: [],
      };
    }
    let buf;
    try {
      buf = Buffer.from(String(entry?.contentBase64 || ''), 'base64');
    } catch {
      return { ok: false, error: 'invalid_base64', failedPath: relPath, applied: [], skipped: [] };
    }
    if (!buf.length || buf.length > MAX_SYNC_FILE_BYTES) {
      return {
        ok: false,
        error: buf.length === 0 ? 'empty_payload' : 'payload_too_large',
        failedPath: relPath,
        applied: [],
        skipped: [],
      };
    }
    const actualSha = sha256Hex(buf);
    if (entry?.sha256 && actualSha !== String(entry.sha256).toLowerCase()) {
      return { ok: false, error: 'sha256_mismatch', failedPath: relPath, applied: [], skipped: [] };
    }
    if (existsSync(absPath)) {
      try {
        const curSha = sha256Hex(readFileSync(absPath));
        if (curSha === actualSha) {
          skipped.push(relPath);
          continue;
        }
      } catch {}
    }
    const check = await validateSyncBuffer(buf, relPath);
    if (!check.ok) {
      return {
        ok: false,
        error: 'validation_failed',
        failedPath: relPath,
        detail: check.error || 'syntax_error',
        applied: [],
        skipped: [],
      };
    }
    staged.push({
      relPath,
      absPath,
      buf,
      sha256: actualSha,
      mtimeMs: Number(entry?.mtimeMs) || Date.now(),
      kind: classifySyncRelPath(relPath),
    });
  }

  const applied = [];
  let needsUiReload = false;
  let needsEngineRestart = false;
  let needsNativeRebuild = false;

  for (const item of staged) {
    mkdirSync(join(item.absPath, '..'), { recursive: true });
    if (existsSync(item.absPath)) {
      try {
        mkdirSync(backupDir, { recursive: true });
        const safeBackupName = `${Date.now()}-${item.relPath.replace(/\//g, '__')}`;
        copyFileSync(item.absPath, join(backupDir, safeBackupName));
      } catch {}
    }
    const tmpDest = `${item.absPath}.hddsync.${process.pid}.${Date.now()}.tmp`;
    try {
      writeFileSync(tmpDest, item.buf);
      renameSync(tmpDest, item.absPath);
      const targetTime = new Date(Math.min(Date.now(), Math.max(0, item.mtimeMs)));
      try { utimesSync(item.absPath, targetTime, targetTime); } catch {}
    } catch (err) {
      try { unlinkSync(tmpDest); } catch {}
      return {
        ok: false,
        error: err?.message || 'write_failed',
        failedPath: item.relPath,
        applied,
        skipped,
        needsUiReload,
        needsEngineRestart,
        needsNativeRebuild,
      };
    }
    applied.push(item.relPath);
    if (item.kind === 'renderer') {
      needsUiReload = true;
    } else if (item.kind === 'engine') {
      needsEngineRestart = true;
      needsUiReload = true;
    } else if (item.kind === 'native') {
      needsNativeRebuild = true;
    }
  }

  return {
    ok: true,
    applied,
    skipped,
    needsUiReload,
    needsEngineRestart,
    needsNativeRebuild,
  };
}

function createCodeWatcher(repoRoot, opts = {}) {
  const debounceMs = Math.max(120, Number(opts.debounceMs) || 650);
  const onChanged = typeof opts.onChanged === 'function' ? opts.onChanged : () => {};

  const knownHashes = new Map();
  const suppressedFiles = new Map();
  const pendingPaths = new Set();
  const watchers = [];
  let debounceTimer = null;
  let stopped = false;

  function refreshKnown() {
    const manifest = scanSyncManifest(repoRoot);
    knownHashes.clear();
    for (const f of manifest.files) {
      knownHashes.set(f.relPath, f.sha256);
    }
    return manifest;
  }

  function markApplied(relPath, sha256, suppressMs = 3500) {
    const norm = normalizeRelPath(relPath);
    if (!isAllowedSyncRelPath(norm)) return;
    if (sha256) knownHashes.set(norm, sha256);
    suppressedFiles.set(norm, {
      sha256: String(sha256 || ''),
      until: Date.now() + Math.max(500, Number(suppressMs) || 3500),
    });
  }

  async function flushPending() {
    debounceTimer = null;
    if (stopped || pendingPaths.size === 0) return;
    const candidates = Array.from(pendingPaths);
    pendingPaths.clear();

    const now = Date.now();
    const changedPayloads = [];
    for (const relPath of candidates) {
      if (relPath === '*all*') {
        const fresh = scanSyncManifest(repoRoot);
        for (const f of fresh.files) {
          const prevSha = knownHashes.get(f.relPath);
          if (prevSha === f.sha256) continue;
          const sup = suppressedFiles.get(f.relPath);
          if (sup && now < sup.until && sup.sha256 === f.sha256) continue;
          const payload = readSyncFilePayload(repoRoot, f.relPath);
          if (!payload) continue;
          const check = await validateSyncBuffer(Buffer.from(payload.contentBase64, 'base64'), payload.relPath);
          if (check.ok) {
            knownHashes.set(payload.relPath, payload.sha256);
            changedPayloads.push(payload);
          }
        }
        continue;
      }

      const payload = readSyncFilePayload(repoRoot, relPath);
      if (!payload) continue;
      const sup = suppressedFiles.get(payload.relPath);
      if (sup && now < sup.until && sup.sha256 === payload.sha256) {
        knownHashes.set(payload.relPath, payload.sha256);
        continue;
      }
      if (sup && now >= sup.until) suppressedFiles.delete(payload.relPath);

      if (knownHashes.get(payload.relPath) === payload.sha256) continue;
      const check = await validateSyncBuffer(Buffer.from(payload.contentBase64, 'base64'), payload.relPath);
      if (!check.ok) continue;
      knownHashes.set(payload.relPath, payload.sha256);
      changedPayloads.push(payload);
    }

    if (changedPayloads.length > 0 && !stopped) {
      onChanged(changedPayloads);
    }
  }

  function queueChange(relPath) {
    if (stopped) return;
    pendingPaths.add(relPath);
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      flushPending().catch(() => {});
    }, debounceMs);
    if (typeof debounceTimer.unref === 'function') debounceTimer.unref();
  }

  refreshKnown();
  const root = resolve(repoRoot);
  for (const subdir of WATCH_SUBDIRS) {
    const absDir = join(root, ...subdir.split('/'));
    if (!existsSync(absDir)) continue;
    try {
      const w = watch(absDir, { persistent: false }, (_eventType, filename) => {
        if (stopped) return;
        if (!filename) {
          queueChange('*all*');
          return;
        }
        const name = String(filename).replace(/\\/g, '/');
        if (name.includes('.hddsync.')) return;
        const relPath = `${subdir}/${name}`;
        if (!isAllowedSyncRelPath(relPath)) return;
        queueChange(relPath);
      });
      w.on('error', () => {});
      watchers.push(w);
    } catch {
      // Ignore watch attach failures in restricted environments.
    }
  }

  return {
    markApplied,
    refreshKnown,
    stop: () => {
      stopped = true;
      clearTimeout(debounceTimer);
      debounceTimer = null;
      pendingPaths.clear();
      while (watchers.length) {
        const w = watchers.pop();
        try { w.close(); } catch {}
      }
    },
  };
}

module.exports = {
  MAX_SYNC_FILE_BYTES,
  isAllowedSyncRelPath,
  classifySyncRelPath,
  resolveSafeSyncPath,
  scanSyncManifest,
  readSyncFilePayload,
  validateSyncBuffer,
  computeManifestDiff,
  applyIncomingSyncBundle,
  createCodeWatcher,
};
