/**
 * Fairy III · H.D.D Tailscale Mesh Peer Sync (PC Hub <-> MacBook/Laptop Satellite)
 * Zero external dependencies: implements RFC 6455 WebSocket + HTTP peer endpoints
 * over pure Node.js `http`, `crypto`, and `os`.
 *
 * Security model:
 * - Hub ONLY binds to the local Tailscale CGNAT interface (100.64.0.0/10) by default
 *   (or an explicit `bindHost` override in isolated tests), never `0.0.0.0`.
 * - Every HTTP & WebSocket request requires `X-HDD-Token` (or `?token=`) verified with
 *   `crypto.timingSafeEqual` over SHA-256 digests.
 */
const { execFile } = require('node:child_process');
const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const { basename, extname, join, resolve, sep } = require('node:path');
const {
  scanSyncManifest,
  readSyncFilePayload,
  validateSyncBuffer,
  computeManifestDiff,
  applyIncomingSyncBundle,
  createCodeWatcher,
} = require('./code-sync.cjs');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD_BYTES = 8 * 1024 * 1024;
const MAX_HTTP_DROP_BYTES = 16 * 1024 * 1024;
const MAX_HTTP_VAULT_ITEM_BYTES = 22 * 1024 * 1024;
const DISCONNECT_FAILSAFE_MS = 15_000;
const SATELLITE_HANDSHAKE_MS = 2_500;
const SATELLITE_GRACE_MS = 3_500;
const SUMMON_TRANSIT_MS = 380;
const VAULT_MAX_ITEMS = 60;
const VAULT_PRECACHE_MAX_BYTES = 30 * 1024 * 1024;
const VAULT_DRAG_CACHE_MAX_BYTES = 200 * 1024 * 1024;
const VAULT_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif']);
const VAULT_VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.wmv', '.flv']);

function isSafeHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
  } catch {}
  return '';
}

function inferFileVaultKind(nameOrPath) {
  const ext = extname(String(nameOrPath || '')).toLowerCase();
  if (VAULT_IMAGE_EXTS.has(ext)) return 'image';
  if (VAULT_VIDEO_EXTS.has(ext)) return 'video';
  return 'file';
}

function inferUrlMediaType(urlStr) {
  try {
    const u = new URL(String(urlStr || '').trim());
    const host = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();
    if (
      /\.(mp4|mov|mkv|webm|avi|m4v)(?:$|\?)/i.test(path) ||
      /(youtube\.com|youtu\.be|tiktok\.com|vimeo\.com|twitch\.tv|bilibili\.com|fb\.watch|dailymotion\.com)/i.test(host) ||
      (host.includes('facebook.com') && /^\/(watch|reel)/i.test(path))
    ) {
      return 'video';
    }
    if (/\.(png|jpe?g|webp|gif|bmp|svg|avif)(?:$|\?)/i.test(path)) {
      return 'image';
    }
  } catch {}
  return 'web';
}

function extractFirstHttpUrl(rawText) {
  const m = String(rawText || '').match(/https?:\/\/[^\s"'<>]+/i);
  return m ? isSafeHttpUrl(m[0]) : '';
}

function deriveLinkDisplayName(urlStr, rawTitle = '') {
  const cleanTitle = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  if (cleanTitle && cleanTitle !== urlStr && !/^https?:\/\//i.test(cleanTitle)) {
    return cleanTitle.slice(0, 110);
  }
  try {
    const u = new URL(urlStr);
    const host = u.hostname.replace(/^www\./i, '');
    const path = (u.pathname && u.pathname !== '/') ? u.pathname.replace(/\/+$/, '') : '';
    const suffix = `${path}${u.search ? u.search.slice(0, 28) : ''}`;
    const label = suffix ? `${host}${suffix}` : host;
    return label.slice(0, 110);
  } catch {
    return String(urlStr || 'Liên kết').slice(0, 110);
  }
}

function isTailscaleIp(ip) {
  const parts = String(ip || '').trim().split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function detectTailscaleIp() {
  try {
    const ifaces = os.networkInterfaces() || {};
    const candidates = [];
    for (const [name, addrs] of Object.entries(ifaces)) {
      if (!Array.isArray(addrs)) continue;
      for (const info of addrs) {
        if (!info || info.internal) continue;
        const fam = String(info.family || '');
        if (fam !== 'IPv4' && info.family !== 4) continue;
        if (isTailscaleIp(info.address)) {
          const preferred = /tailscale|utun/i.test(name) ? 0 : 1;
          candidates.push({ ip: info.address, preferred });
        }
      }
    }
    candidates.sort((a, b) => a.preferred - b.preferred);
    return candidates[0]?.ip || '';
  } catch {
    return '';
  }
}

function execTailscaleJson(cmdPath) {
  return new Promise((resolve) => {
    execFile(cmdPath, ['status', '--json'], { encoding: 'utf-8', timeout: 2500, windowsHide: true }, (err, stdout) => {
      if (err || !stdout) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve(null);
      }
    });
  });
}

async function discoverTailscalePeers() {
  const bins = process.platform === 'darwin'
    ? ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', 'tailscale']
    : process.platform === 'win32'
      ? ['tailscale', 'C:\\Program Files\\Tailscale\\tailscale.exe']
      : ['tailscale'];

  let status = null;
  for (const bin of bins) {
    status = await execTailscaleJson(bin);
    if (status && typeof status === 'object') break;
  }
  if (!status || !status.Peer) {
    return [];
  }

  const out = [];
  for (const peer of Object.values(status.Peer || {})) {
    if (!peer || typeof peer !== 'object') continue;
    const ips = Array.isArray(peer.TailscaleIPs) ? peer.TailscaleIPs : [];
    const ipv4 = ips.find((ip) => /^\d+\.\d+\.\d+\.\d+$/.test(String(ip))) || '';
    if (!ipv4) continue;
    out.push({
      hostName: String(peer.HostName || peer.DNSName || ipv4).replace(/\.$/, ''),
      dnsName: String(peer.DNSName || '').replace(/\.$/, ''),
      ip: ipv4,
      os: String(peer.OS || ''),
      online: Boolean(peer.Online),
    });
  }
  out.sort((a, b) => Number(b.online) - Number(a.online) || a.hostName.localeCompare(b.hostName));
  return out;
}

function verifyToken(expectedToken, providedToken) {
  const a = String(expectedToken || '').trim().toUpperCase();
  const b = String(providedToken || '').trim().toUpperCase();
  if (!a || !b) return false;
  const da = createHash('sha256').update(a, 'utf8').digest();
  const db = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(da, db);
}

function oppositeEdge(edge) {
  return edge === 'right' ? 'left' : 'right';
}

function encodeWsFrame(opcode, payloadInput = Buffer.alloc(0), masked = false) {
  const payload = Buffer.isBuffer(payloadInput)
    ? payloadInput
    : Buffer.from(String(payloadInput || ''), 'utf8');
  const len = payload.length;
  const maskBit = masked ? 0x80 : 0;

  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = maskBit | len;
  } else if (len <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = maskBit | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = maskBit | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  if (!masked) {
    return Buffer.concat([header, payload]);
  }

  const maskKey = randomBytes(4);
  const maskedPayload = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 1) {
    maskedPayload[i] = payload[i] ^ maskKey[i & 3];
  }
  return Buffer.concat([header, maskKey, maskedPayload]);
}

function createWsFrameParser(onFrame, onError) {
  let buf = Buffer.alloc(0);
  let fragOpcode = 0;
  let fragChunks = [];
  let fragTotal = 0;

  function push(chunk) {
    if (!chunk || !chunk.length) return;
    buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);

    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buf.length < offset + 2) break;
        payloadLen = buf.readUInt16BE(offset);
        offset += 2;
      } else if (payloadLen === 127) {
        if (buf.length < offset + 8) break;
        const big = buf.readBigUInt64BE(offset);
        if (big > BigInt(MAX_WS_PAYLOAD_BYTES)) {
          if (onError) onError(new Error('ws_payload_too_large'));
          return;
        }
        payloadLen = Number(big);
        offset += 8;
      }

      if (payloadLen > MAX_WS_PAYLOAD_BYTES) {
        if (onError) onError(new Error('ws_payload_too_large'));
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + payloadLen) break;

      let maskKey = null;
      if (masked) {
        maskKey = buf.subarray(offset, offset + 4);
        offset += 4;
      }

      const rawPayload = buf.subarray(offset, offset + payloadLen);
      buf = buf.subarray(offset + payloadLen);

      let payload;
      if (masked && maskKey) {
        payload = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i += 1) {
          payload[i] = rawPayload[i] ^ maskKey[i & 3];
        }
      } else {
        payload = Buffer.from(rawPayload);
      }

      // Control frames (ping/pong/close) can arrive even between fragmented frames.
      if (opcode >= 0x8) {
        onFrame({ opcode, payload });
        continue;
      }

      if (opcode !== 0x0) {
        if (!fin) {
          fragOpcode = opcode;
          fragChunks = [payload];
          fragTotal = payload.length;
        } else {
          fragOpcode = 0;
          fragChunks = [];
          fragTotal = 0;
          onFrame({ opcode, payload });
        }
      } else {
        // Continuation frame (0x0)
        if (!fragOpcode) continue;
        fragTotal += payload.length;
        if (fragTotal > MAX_WS_PAYLOAD_BYTES) {
          if (onError) onError(new Error('ws_fragment_too_large'));
          return;
        }
        fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(fragChunks);
          const doneOp = fragOpcode;
          fragOpcode = 0;
          fragChunks = [];
          fragTotal = 0;
          onFrame({ opcode: doneOp, payload: full });
        }
      }
    }
  }

  return { push };
}

function wrapWsSocket(socket, isClient, { onMessage, onClose, initialHead = null }) {
  try {
    socket.setNoDelay(true);
  } catch {}
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    if (onClose) onClose();
  };

  const sendRaw = (buf) => {
    if (closed || !socket || socket.destroyed || !socket.writable) return false;
    try {
      socket.write(buf);
      return true;
    } catch {
      return false;
    }
  };

  const parser = createWsFrameParser(
    ({ opcode, payload }) => {
      if (opcode === 0x8) {
        try {
          sendRaw(encodeWsFrame(0x8, Buffer.alloc(0), isClient));
          socket.end();
        } catch {}
        finish();
        return;
      }
      if (opcode === 0x9) {
        sendRaw(encodeWsFrame(0xa, payload, isClient));
        return;
      }
      if (opcode === 0xa) {
        if (onMessage) onMessage({ __pong: true, payload: payload.toString('utf8') });
        return;
      }
      if (opcode === 0x1) {
        try {
          const parsed = JSON.parse(payload.toString('utf8'));
          if (onMessage && parsed && typeof parsed === 'object') {
            onMessage(parsed);
          }
        } catch {
          // Ignore malformed JSON frame.
        }
      }
    },
    () => {
      try {
        socket.destroy();
      } catch {}
      finish();
    }
  );

  socket.on('data', (chunk) => parser.push(chunk));
  socket.on('close', finish);
  socket.on('end', finish);
  socket.on('error', finish);

  if (initialHead && initialHead.length) {
    parser.push(initialHead);
  }

  return {
    sendJson: (obj) => sendRaw(encodeWsFrame(0x1, JSON.stringify(obj), isClient)),
    ping: (tag = '') => sendRaw(encodeWsFrame(0x9, Buffer.from(String(tag || ''), 'utf8'), isClient)),
    close: () => {
      if (closed) return;
      closed = true;
      try {
        if (socket.writable && !socket.destroyed) {
          socket.write(encodeWsFrame(0x8, Buffer.alloc(0), isClient));
          socket.end();
        }
      } catch {}
      setTimeout(() => {
        try {
          if (!socket.destroyed) socket.destroy();
        } catch {}
      }, 150);
    },
    isOpen: () => !closed && !socket.destroyed && socket.writable,
  };
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        fail(new Error('payload_too_large'));
        try { req.destroy(); } catch {}
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', fail);
  });
}

function extractTokenFromReq(req) {
  const headerTok = String(req.headers?.['x-hdd-token'] || '').trim();
  if (headerTok) return headerTok;
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    return String(u.searchParams.get('token') || '').trim();
  } catch {
    return '';
  }
}

function createPeerSyncManager(opts = {}) {
  const getConfig = typeof opts.getConfig === 'function' ? opts.getConfig : () => ({});
  const onUpdateConfig = typeof opts.onUpdateConfig === 'function' ? opts.onUpdateConfig : () => {};
  const emitSpeak = typeof opts.emitSpeak === 'function' ? opts.emitSpeak : () => {};
  const emitButlerEvent = typeof opts.emitButlerEvent === 'function' ? opts.emitButlerEvent : () => {};
  const pushState = typeof opts.pushState === 'function' ? opts.pushState : () => {};
  const synthesizeWavForPeer = typeof opts.synthesizeWavForPeer === 'function' ? opts.synthesizeWavForPeer : null;
  const handleRemoteDrop = typeof opts.handleRemoteDrop === 'function' ? opts.handleRemoteDrop : null;
  const voiceDir = String(opts.voiceDir || '').trim();
  const vaultDir = String(opts.vaultDir || join(os.tmpdir(), 'fairy-hdd-vault')).trim();
  const downloadsDir = String(opts.downloadsDir || join(os.homedir(), 'Downloads')).trim();
  const repoRoot = String(opts.repoRoot || '').trim();
  const onCodeApplied = typeof opts.onCodeApplied === 'function' ? opts.onCodeApplied : null;
  const onSyncDuoMode = typeof opts.onSyncDuoMode === 'function' ? opts.onSyncDuoMode : null;
  const onSplitDuoActivated = typeof opts.onSplitDuoActivated === 'function' ? opts.onSplitDuoActivated : null;
  const codeWatchDebounceMs = Math.max(120, Number(opts.codeWatchDebounceMs) || 650);
  const bindHostOverride = String(opts.bindHost || '').trim();
  const disconnectFailsafeMs = Number(opts.disconnectFailsafeMs) || DISCONNECT_FAILSAFE_MS;
  const satelliteHandshakeMs = Math.max(
    0,
    opts.satelliteHandshakeMs !== undefined ? Number(opts.satelliteHandshakeMs) : SATELLITE_HANDSHAKE_MS,
  );
  const satelliteGraceMs = Math.max(
    0,
    opts.satelliteGraceMs !== undefined ? Number(opts.satelliteGraceMs) : SATELLITE_GRACE_MS,
  );
  const summonTransitMs = Math.max(
    0,
    opts.summonTransitMs !== undefined ? Number(opts.summonTransitMs) : SUMMON_TRANSIT_MS,
  );

  let started = false;
  let httpServer = null;
  let actualBindHost = '';
  let bindError = '';
  let discoveredPeers = [];
  let hostRetryTimer = null;
  let clientWs = null;
  let clientConnectTimer = null;
  let clientPingTimer = null;
  let clientRetryDelayMs = 1500;
  let lastConnected = false;
  let satelliteHandshaked = false;
  let satelliteHandshakeTimer = null;
  let satelliteGraceActive = false;
  let satelliteGraceTimer = null;
  let pendingRecallTimer = null;
  let latencyMs = 0;
  let hostStateSnapshot = null;
  let lastBroadcastSig = '';
  let peerAudioSeq = 0;

  // Hub state: map of connected satellite devices keyed by deviceId
  const peers = new Map();
  const disconnectTimers = new Map();
  let owners = { fairy: '', youkai: '' };
  let hubInfo = { deviceId: '', deviceName: '', peerEdge: 'left' };

  // Tailscale File Vault ("Kho Dữ Liệu H.D.D") state
  const dragCacheDir = join(vaultDir, 'drag-cache');
  let vaultItems = [];
  const vaultPathMap = new Map();
  const satDragCacheMap = new Map();
  const satDragCacheInFlight = new Map();
  const satPrecacheQueue = [];
  let satPrecacheRunning = false;
  let hubVaultLoaded = false;
  let activeTransfer = null;
  let lastTransferPushAt = 0;
  let lastTransferPct = -1;

  function sanitizeVaultIdSegment(id) {
    return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  }

  function resolveSatDragCachePath(item) {
    if (!item || item.kind === 'link' || item.kind === 'text') return '';
    const safeId = sanitizeVaultIdSegment(item.id);
    if (!safeId) return '';
    const mapped = satDragCacheMap.get(item.id);
    if (mapped && existsSync(mapped)) {
      try {
        const st = statSync(mapped);
        if (st.isFile() && (!item.size || st.size === Number(item.size))) return mapped;
      } catch {}
    }
    const candidate = join(dragCacheDir, safeId, sanitizeVaultFileName(item.name));
    if (existsSync(candidate)) {
      try {
        const st = statSync(candidate);
        if (st.isFile() && (!item.size || st.size === Number(item.size))) {
          satDragCacheMap.set(item.id, candidate);
          return candidate;
        }
      } catch {}
    }
    return '';
  }

  function removeSatDragCacheItem(id) {
    const safeId = sanitizeVaultIdSegment(id);
    satDragCacheMap.delete(id);
    if (!safeId) return;
    try {
      rmSync(join(dragCacheDir, safeId), { recursive: true, force: true });
    } catch {}
  }

  function cleanupSatDragCacheForItems(items) {
    const validIds = new Set((Array.isArray(items) ? items : []).map((it) => sanitizeVaultIdSegment(it?.id)).filter(Boolean));
    for (const k of Array.from(satDragCacheMap.keys())) {
      if (!validIds.has(sanitizeVaultIdSegment(k))) {
        satDragCacheMap.delete(k);
      }
    }
    if (!existsSync(dragCacheDir)) return;
    try {
      for (const ent of readdirSync(dragCacheDir, { withFileTypes: true })) {
        if (!ent.isDirectory()) continue;
        if (!validIds.has(ent.name)) {
          try { rmSync(join(dragCacheDir, ent.name), { recursive: true, force: true }); } catch {}
        }
      }
    } catch {}
  }

  function pruneSatDragCache() {
    if (!existsSync(dragCacheDir)) return;
    try {
      const entries = [];
      let totalSize = 0;
      for (const ent of readdirSync(dragCacheDir, { withFileTypes: true })) {
        if (!ent.isDirectory()) continue;
        const dirPath = join(dragCacheDir, ent.name);
        let dirSize = 0;
        let oldestMtime = Infinity;
        for (const f of readdirSync(dirPath, { withFileTypes: true })) {
          if (!f.isFile() || f.name.endsWith('.part')) continue;
          try {
            const st = statSync(join(dirPath, f.name));
            dirSize += st.size;
            if (st.mtimeMs < oldestMtime) oldestMtime = st.mtimeMs;
          } catch {}
        }
        totalSize += dirSize;
        entries.push({ id: ent.name, dirPath, size: dirSize, mtimeMs: oldestMtime });
      }
      if (totalSize <= VAULT_DRAG_CACHE_MAX_BYTES) return;
      entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const e of entries) {
        if (totalSize <= VAULT_DRAG_CACHE_MAX_BYTES) break;
        try {
          rmSync(e.dirPath, { recursive: true, force: true });
          satDragCacheMap.delete(e.id);
          totalSize -= e.size;
        } catch {}
      }
    } catch {}
  }

  function downloadFromHubStream({ host, port, token, targetId, destPath, displayName, expectedSize = 0, silent = false }) {
    const partPath = `${destPath}.part`;
    return new Promise((resolvePromise) => {
      let settled = false;
      const done = (out) => {
        if (settled) return;
        settled = true;
        if (!silent) updateTransferProgress(null);
        resolvePromise(out);
      };
      const req = http.request({
        host,
        port,
        path: `/api/peer/vault/download/${encodeURIComponent(targetId)}`,
        method: 'GET',
        headers: { 'X-HDD-Token': token },
        timeout: 0,
      }, (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          done({ ok: false, error: `http_${res.statusCode || 0}` });
          return;
        }
        const totalBytes = Number(res.headers['content-length'] || expectedSize || 0) || 0;
        try {
          mkdirSync(resolve(destPath, '..'), { recursive: true });
        } catch {}
        let ws;
        try {
          ws = createWriteStream(partPath);
        } catch (err) {
          res.resume();
          done({ ok: false, error: err?.message || 'open_part_failed' });
          return;
        }
        let bytesDone = 0;
        let resEnded = false;
        const abortDl = (errMsg) => {
          try { res.unpipe(ws); } catch {}
          try { ws.destroy(); } catch {}
          try { if (existsSync(partPath)) unlinkSync(partPath); } catch {}
          done({ ok: false, error: errMsg });
        };
        if (!silent) {
          updateTransferProgress({
            id: targetId,
            name: displayName,
            direction: 'download',
            bytesDone: 0,
            bytesTotal: totalBytes,
          }, true);
        }
        res.on('data', (chunk) => {
          bytesDone += chunk.length;
          if (!silent) {
            updateTransferProgress({
              id: targetId,
              name: displayName,
              direction: 'download',
              bytesDone,
              bytesTotal: totalBytes || bytesDone,
            });
          }
        });
        res.on('end', () => { resEnded = true; });
        res.on('aborted', () => abortDl('download_aborted'));
        res.on('close', () => {
          if (!resEnded && !settled) abortDl('download_closed');
        });
        res.on('error', (err) => abortDl(err?.message || 'stream_error'));
        ws.on('error', (err) => abortDl(err?.message || 'write_error'));
        ws.on('finish', () => {
          if (settled) return;
          if (!resEnded || (totalBytes > 0 && bytesDone < totalBytes)) {
            abortDl('download_incomplete');
            return;
          }
          try {
            renameSync(partPath, destPath);
          } catch (err) {
            abortDl(err?.message || 'rename_failed');
            return;
          }
          done({ ok: true, filePath: destPath, bytesDone });
        });
        res.pipe(ws);
      });
      req.setTimeout(0);
      req.on('error', (err) => done({ ok: false, error: err?.message || 'network_error' }));
      req.end();
    });
  }

  async function ensureSatDragCached(item, { silent = true } = {}) {
    if (!item || !item.id || item.kind === 'link' || item.kind === 'text') {
      return { ok: false, error: 'not_a_file' };
    }
    const existing = resolveSatDragCachePath(item);
    if (existing) return { ok: true, filePath: existing, item, cached: true };
    if (satDragCacheInFlight.has(item.id)) {
      return satDragCacheInFlight.get(item.id);
    }
    const cfg = readCfg();
    if (!cfg.hubHost || !cfg.pairToken) {
      return { ok: false, error: 'missing_hub_config' };
    }
    const safeId = sanitizeVaultIdSegment(item.id);
    const safeName = sanitizeVaultFileName(item.name);
    if (!safeId) return { ok: false, error: 'invalid_id' };
    const destPath = join(dragCacheDir, safeId, safeName);

    const task = (async () => {
      const res = await downloadFromHubStream({
        host: cfg.hubHost,
        port: cfg.port,
        token: cfg.pairToken,
        targetId: item.id,
        destPath,
        displayName: item.name || safeName,
        expectedSize: item.size || 0,
        silent,
      });
      if (res?.ok && res.filePath && existsSync(res.filePath)) {
        satDragCacheMap.set(item.id, res.filePath);
        pruneSatDragCache();
        pushState();
        return { ok: true, filePath: res.filePath, item, cached: false };
      }
      return { ok: false, error: res?.error || 'precache_failed' };
    })().finally(() => {
      satDragCacheInFlight.delete(item.id);
    });

    satDragCacheInFlight.set(item.id, task);
    return task;
  }

  function drainSatPrecacheQueue() {
    if (satPrecacheRunning) return;
    satPrecacheRunning = true;
    (async () => {
      try {
        while (satPrecacheQueue.length > 0) {
          const cfg = readCfg();
          if (!started || !cfg.enabled || cfg.role !== 'satellite' || !cfg.hubHost || !cfg.pairToken) break;
          const nextItem = satPrecacheQueue.shift();
          if (!nextItem) continue;
          if (!vaultItems.some((it) => it.id === nextItem.id)) continue;
          if (resolveSatDragCachePath(nextItem)) continue;
          await ensureSatDragCached(nextItem, { silent: true });
        }
      } finally {
        satPrecacheRunning = false;
      }
    })();
  }

  function scheduleSatPrecache(items) {
    const cfg = readCfg();
    const list = Array.isArray(items) ? items : [];
    cleanupSatDragCacheForItems(list);
    if (!started || !cfg.enabled || cfg.role !== 'satellite' || !cfg.hubHost || !cfg.pairToken) return;
    for (const it of list) {
      if (!it || !it.id || it.kind === 'link' || it.kind === 'text') continue;
      if (Number(it.size || 0) <= 0 || Number(it.size || 0) > VAULT_PRECACHE_MAX_BYTES) continue;
      if (resolveSatDragCachePath(it)) continue;
      if (!satPrecacheQueue.some((q) => q.id === it.id)) {
        satPrecacheQueue.push(it);
      }
    }
    if (satPrecacheQueue.length > 0) {
      drainSatPrecacheQueue();
    }
  }

  // Bidirectional code hot-sync state
  let codeWatcher = null;
  let localCodeManifest = null;
  let peerCodeRevision = '';
  let peerCodeFileCount = 0;
  let lastCodeSync = null;
  let codeSyncQueue = Promise.resolve();

  function formatVaultBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function sanitizeVaultFileName(rawName) {
    const base = basename(String(rawName || 'file.bin').replace(/[\x00-\x1f]/g, ''));
    const cleaned = base.replace(/[\\/?%*:|"<>]/g, '_').trim();
    if (!cleaned || cleaned === '.' || cleaned === '..') return 'file.bin';
    if (cleaned.length <= 140) return cleaned;
    const ext = extname(cleaned).slice(0, 20);
    return `${cleaned.slice(0, 140 - ext.length)}${ext}`;
  }

  function buildCorsHeaders(req) {
    const origin = String(req?.headers?.origin || '').trim();
    if (/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
      return {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-HDD-Token, X-HDD-Filename, X-HDD-Size',
        'Vary': 'Origin',
      };
    }
    return {};
  }

  function updateTransferProgress(xfer, force = false) {
    if (!xfer) {
      if (activeTransfer !== null) {
        activeTransfer = null;
        lastTransferPct = -1;
        pushState();
      }
      return;
    }
    const total = Number(xfer.bytesTotal) || 0;
    const done = Number(xfer.bytesDone) || 0;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    activeTransfer = {
      id: String(xfer.id || ''),
      name: String(xfer.name || ''),
      direction: xfer.direction === 'download' ? 'download' : 'upload',
      bytesDone: done,
      bytesTotal: total,
      percent: pct,
    };
    const now = Date.now();
    if (force || pct !== lastTransferPct && (pct - lastTransferPct >= 5 || now - lastTransferPushAt >= 250 || pct >= 100)) {
      lastTransferPushAt = now;
      lastTransferPct = pct;
      pushState();
    }
  }

  function unlinkIfManagedVaultCopy(item, localPath) {
    if (!item?.isManagedCopy || !localPath) return false;
    const resolvedVault = resolve(vaultDir);
    const resolvedFile = resolve(localPath);
    if (!resolvedFile.startsWith(`${resolvedVault}${sep}`) && resolvedFile !== resolvedVault) return false;
    if (!existsSync(resolvedFile)) return false;
    try {
      unlinkSync(resolvedFile);
      return true;
    } catch {
      return false;
    }
  }

  function saveHubVaultIndex() {
    if (readCfg().role !== 'hub') return;
    try {
      mkdirSync(vaultDir, { recursive: true });
      const rows = vaultItems.map((it) => ({
        ...it,
        localPath: vaultPathMap.get(it.id) || '',
      }));
      writeFileSync(join(vaultDir, 'vault-index.json'), JSON.stringify(rows, null, 2), 'utf8');
    } catch {}
  }

  function ensureHubVaultLoaded() {
    if (readCfg().role !== 'hub' || hubVaultLoaded) return;
    hubVaultLoaded = true;
    const idxPath = join(vaultDir, 'vault-index.json');
    if (!existsSync(idxPath)) return;
    try {
      const parsed = JSON.parse(readFileSync(idxPath, 'utf8'));
      if (!Array.isArray(parsed)) return;
      const nextItems = [];
      vaultPathMap.clear();
      for (const row of parsed.slice(0, VAULT_MAX_ITEMS)) {
        if (!row || !row.id) continue;
        const rawKind = String(row.kind || '').trim();
        if (rawKind === 'link') {
          const safeUrl = isSafeHttpUrl(row.url);
          if (!safeUrl) continue;
          nextItems.push({
            id: String(row.id),
            kind: 'link',
            mediaType: String(row.mediaType || inferUrlMediaType(safeUrl)),
            name: String(row.name || deriveLinkDisplayName(safeUrl)).replace(/\s+/g, ' ').trim().slice(0, 140) || safeUrl,
            url: safeUrl,
            sourceUrl: safeUrl,
            content: String(row.content || '').slice(0, 4096),
            size: Number(row.size) || Buffer.byteLength(safeUrl, 'utf8'),
            ext: '',
            fromDeviceId: String(row.fromDeviceId || ''),
            fromDeviceName: String(row.fromDeviceName || ''),
            createdAt: Number(row.createdAt) || Date.now(),
            isManagedCopy: false,
          });
          continue;
        }
        if (rawKind === 'text') {
          const content = String(row.content || row.name || '').trim().slice(0, 65_536);
          if (!content) continue;
          nextItems.push({
            id: String(row.id),
            kind: 'text',
            mediaType: 'text',
            name: String(row.name || content.replace(/\s+/g, ' ').slice(0, 80)).trim().slice(0, 140),
            url: '',
            sourceUrl: '',
            content,
            size: Number(row.size) || Buffer.byteLength(content, 'utf8'),
            ext: '',
            fromDeviceId: String(row.fromDeviceId || ''),
            fromDeviceName: String(row.fromDeviceName || ''),
            createdAt: Number(row.createdAt) || Date.now(),
            isManagedCopy: false,
          });
          continue;
        }
        if (!row.localPath || !existsSync(row.localPath)) continue;
        const safeName = sanitizeVaultFileName(row.name || basename(row.localPath));
        const cleanItem = {
          id: String(row.id),
          kind: (rawKind === 'image' || rawKind === 'video' || rawKind === 'file') ? rawKind : inferFileVaultKind(safeName),
          name: safeName,
          size: Number(row.size) || 0,
          ext: String(row.ext || extname(row.localPath).toLowerCase()),
          sourceUrl: String(row.sourceUrl || ''),
          fromDeviceId: String(row.fromDeviceId || ''),
          fromDeviceName: String(row.fromDeviceName || ''),
          createdAt: Number(row.createdAt) || Date.now(),
          isManagedCopy: Boolean(row.isManagedCopy),
        };
        vaultPathMap.set(cleanItem.id, String(row.localPath));
        nextItems.push(cleanItem);
      }
      vaultItems = nextItems;
    } catch {}
  }

  function publicVaultList() {
    const cfg = readCfg();
    if (cfg.role === 'hub') {
      ensureHubVaultLoaded();
      const kept = [];
      let pruned = false;
      for (const item of vaultItems) {
        if (item.kind === 'link' || item.kind === 'text') {
          kept.push({ ...item });
          continue;
        }
        const p = vaultPathMap.get(item.id);
        if (p && existsSync(p)) {
          kept.push({ ...item });
        } else {
          vaultPathMap.delete(item.id);
          pruned = true;
        }
      }
      if (pruned) {
        vaultItems = kept;
        saveHubVaultIndex();
      }
      return kept;
    }
    return vaultItems.map((it) => ({ ...it }));
  }

  function broadcastVaultSync(newItem = null) {
    const cfg = readCfg();
    if (cfg.role !== 'hub') return;
    const list = publicVaultList();
    broadcastToPeers({ type: 'vault-sync', items: list });
    if (newItem) {
      broadcastToPeers({ type: 'vault-new', item: newItem }, newItem.fromDeviceId || '');
    }
  }

  function commitHubVaultItem(item, newMsgOpts = {}) {
    vaultItems.unshift(item);
    while (vaultItems.length > VAULT_MAX_ITEMS) {
      const evicted = vaultItems.pop();
      if (evicted) {
        const p = vaultPathMap.get(evicted.id);
        vaultPathMap.delete(evicted.id);
        unlinkIfManagedVaultCopy(evicted, p);
      }
    }
    saveHubVaultIndex();
    broadcastVaultSync(item);
    const cfg = readCfg();
    if (item.fromDeviceId !== cfg.deviceId) {
      emitButlerEvent({
        kind: 'peer-vault-new',
        mood: 'smug',
        item,
        quip: newMsgOpts.quip || `— Ting~ ${item.fromDeviceName} vừa đưa ${item.name} vào Kho Dữ Liệu H.D.D.`,
        chip: newMsgOpts.chip || '📦 DỮ LIỆU MỚI',
      });
    }
    pushState();
    return item;
  }

  function registerHubVaultFile({ localPath, name, size, fromDeviceId, fromDeviceName, isManagedCopy, kind, sourceUrl }) {
    ensureHubVaultLoaded();
    const cfg = readCfg();
    const safeName = sanitizeVaultFileName(name || basename(localPath));
    const resolvedKind = (kind === 'image' || kind === 'video' || kind === 'file') ? kind : inferFileVaultKind(safeName);
    const item = {
      id: `v-${randomBytes(6).toString('hex')}`,
      kind: resolvedKind,
      name: safeName,
      size: Number(size) || 0,
      ext: extname(safeName).toLowerCase(),
      sourceUrl: String(sourceUrl || ''),
      fromDeviceId: String(fromDeviceId || cfg.deviceId),
      fromDeviceName: String(fromDeviceName || cfg.deviceName || 'Peer'),
      createdAt: Date.now(),
      isManagedCopy: Boolean(isManagedCopy),
    };
    vaultPathMap.set(item.id, String(localPath));
    const typeNoun = resolvedKind === 'image' ? 'hình ảnh' : (resolvedKind === 'video' ? 'video' : 'tệp');
    const chip = resolvedKind === 'image' ? '🖼 ẢNH MỚI' : (resolvedKind === 'video' ? '🎬 VIDEO MỚI' : '📦 TỆP MỚI');
    return commitHubVaultItem(item, {
      quip: `— Ting~ ${item.fromDeviceName} vừa đưa ${typeNoun} ${item.name} (${formatVaultBytes(item.size)}) vào Kho Dữ Liệu H.D.D.`,
      chip,
    });
  }

  function registerHubVaultData({ kind, mediaType, name, url, content, fromDeviceId, fromDeviceName }) {
    ensureHubVaultLoaded();
    const cfg = readCfg();
    if (kind === 'link') {
      const safeUrl = isSafeHttpUrl(url);
      if (!safeUrl) return null;
      const mType = mediaType || inferUrlMediaType(safeUrl);
      const displayName = deriveLinkDisplayName(safeUrl, name);
      const note = String(content || '').trim().slice(0, 4096);
      const item = {
        id: `v-${randomBytes(6).toString('hex')}`,
        kind: 'link',
        mediaType: mType,
        name: displayName,
        url: safeUrl,
        sourceUrl: safeUrl,
        content: note,
        size: Buffer.byteLength(safeUrl, 'utf8'),
        ext: '',
        fromDeviceId: String(fromDeviceId || cfg.deviceId),
        fromDeviceName: String(fromDeviceName || cfg.deviceName || 'Peer'),
        createdAt: Date.now(),
        isManagedCopy: false,
      };
      const noun = mType === 'video' ? 'liên kết video' : (mType === 'image' ? 'liên kết ảnh' : 'liên kết');
      return commitHubVaultItem(item, {
        quip: `— Ting~ ${item.fromDeviceName} vừa lưu ${noun} ${item.name} vào Kho Dữ Liệu H.D.D.`,
        chip: mType === 'video' ? '🎬 +VIDEO' : '🔗 +LINK',
      });
    }
    const cleanContent = String(content || '').trim().slice(0, 65_536);
    if (!cleanContent) return null;
    const singleLine = cleanContent.replace(/\s+/g, ' ').trim();
    const displayName = String(name || singleLine.slice(0, 80) || 'Ghi chú').trim().slice(0, 140);
    const item = {
      id: `v-${randomBytes(6).toString('hex')}`,
      kind: 'text',
      mediaType: 'text',
      name: displayName,
      url: '',
      sourceUrl: '',
      content: cleanContent,
      size: Buffer.byteLength(cleanContent, 'utf8'),
      ext: '',
      fromDeviceId: String(fromDeviceId || cfg.deviceId),
      fromDeviceName: String(fromDeviceName || cfg.deviceName || 'Peer'),
      createdAt: Date.now(),
      isManagedCopy: false,
    };
    return commitHubVaultItem(item, {
      quip: `— Ting~ ${item.fromDeviceName} vừa lưu ghi chú vào Kho Dữ Liệu H.D.D.`,
      chip: '📝 +GHI CHÚ',
    });
  }

  function extFromImageMimeOrUrl(mimeStr = '', rawUrl = '') {
    const m = String(mimeStr || '').toLowerCase();
    if (m.includes('png')) return '.png';
    if (m.includes('jpeg') || m.includes('jpg')) return '.jpg';
    if (m.includes('webp')) return '.webp';
    if (m.includes('gif')) return '.gif';
    if (m.includes('svg')) return '.svg';
    if (m.includes('avif')) return '.avif';
    if (m.includes('bmp')) return '.bmp';
    try {
      const ext = extname(new URL(rawUrl).pathname).toLowerCase();
      if (VAULT_IMAGE_EXTS.has(ext)) return ext;
    } catch {}
    return '.png';
  }

  async function saveWebImageToHubVault({ imageDataUrl = '', imageUrl = '', url = '', title = '', fromDeviceId, fromDeviceName }) {
    let buf = null;
    let ext = '.png';
    const cleanData = String(imageDataUrl || '').trim();
    const safeImgUrl = isSafeHttpUrl(imageUrl);
    const safePageUrl = isSafeHttpUrl(url);

    if (cleanData) {
      const m = cleanData.match(/^data:image\/([a-z0-9+.-]+);base64,(.+)$/i);
      if (m) {
        try {
          const decoded = Buffer.from(m[2], 'base64');
          if (decoded.length > 0 && decoded.length <= 20 * 1024 * 1024) {
            buf = decoded;
            ext = extFromImageMimeOrUrl(m[1], '');
          }
        } catch {}
      }
    }

    if (!buf && safeImgUrl && typeof fetch === 'function') {
      try {
        const res = await fetch(safeImgUrl, { signal: AbortSignal.timeout(10_000) });
        if (res.ok) {
          const ab = await res.arrayBuffer();
          const downloaded = Buffer.from(ab);
          if (downloaded.length > 0 && downloaded.length <= 20 * 1024 * 1024) {
            buf = downloaded;
            ext = extFromImageMimeOrUrl(res.headers.get('content-type') || '', safeImgUrl);
          }
        }
      } catch {}
    }

    if (buf) {
      let stem = String(title || '').replace(/\s+/g, ' ').trim();
      if (!stem && safeImgUrl) {
        try {
          const uPath = basename(new URL(safeImgUrl).pathname || '');
          stem = uPath ? uPath.replace(/\.[a-z0-9]+$/i, '') : new URL(safeImgUrl).hostname;
        } catch {}
      }
      const rawName = `${stem || `web-image-${Date.now()}`}${ext}`;
      const destPath = pickUniqueDestPath(vaultDir, rawName);
      writeFileSync(destPath, buf);
      return registerHubVaultFile({
        localPath: destPath,
        name: basename(destPath),
        size: buf.length,
        fromDeviceId,
        fromDeviceName,
        isManagedCopy: true,
        kind: 'image',
        sourceUrl: safeImgUrl || safePageUrl,
      });
    }

    const fallbackUrl = safeImgUrl || safePageUrl;
    if (fallbackUrl) {
      return registerHubVaultData({
        kind: 'link',
        mediaType: safeImgUrl ? 'image' : inferUrlMediaType(fallbackUrl),
        name: deriveLinkDisplayName(fallbackUrl, title),
        url: fallbackUrl,
        content: title || '',
        fromDeviceId,
        fromDeviceName,
      });
    }
    return null;
  }

  async function ingestHubVaultItemPayload(payload = {}, fallbackDevice = {}) {
    const cfg = readCfg();
    const fromDeviceId = String(payload?.fromDeviceId || fallbackDevice.fromDeviceId || cfg.deviceId);
    const fromDeviceName = String(payload?.fromDeviceName || fallbackDevice.fromDeviceName || cfg.deviceName || 'Peer');
    const cleanImgData = String(payload?.imageDataUrl || '').trim();
    const safeImgUrl = isSafeHttpUrl(payload?.imageUrl);
    const safeVideoUrl = isSafeHttpUrl(payload?.videoUrl);
    const cleanText = String(payload?.text || payload?.content || '').trim();
    const safeUrl = isSafeHttpUrl(payload?.url) || safeVideoUrl || (cleanText && !/\s/.test(cleanText) ? extractFirstHttpUrl(cleanText) : '');
    const title = String(payload?.title || payload?.name || '').trim();

    if (cleanImgData || safeImgUrl) {
      return saveWebImageToHubVault({
        imageDataUrl: cleanImgData,
        imageUrl: safeImgUrl,
        url: safeUrl,
        title,
        fromDeviceId,
        fromDeviceName,
      });
    }
    if (safeUrl) {
      return registerHubVaultData({
        kind: 'link',
        mediaType: safeVideoUrl && !isSafeHttpUrl(payload?.url) ? 'video' : inferUrlMediaType(safeUrl),
        name: deriveLinkDisplayName(safeUrl, title || (cleanText && cleanText !== safeUrl ? cleanText : '')),
        url: safeUrl,
        content: cleanText && cleanText !== safeUrl ? cleanText : title,
        fromDeviceId,
        fromDeviceName,
      });
    }
    if (cleanText) {
      return registerHubVaultData({
        kind: 'text',
        name: title,
        content: cleanText,
        fromDeviceId,
        fromDeviceName,
      });
    }
    return null;
  }

  function deleteHubVaultItem(id) {
    ensureHubVaultLoaded();
    const targetId = String(id || '').trim();
    const idx = vaultItems.findIndex((it) => it.id === targetId);
    if (idx < 0) return { ok: false, error: 'not_found' };
    const [removed] = vaultItems.splice(idx, 1);
    const localPath = vaultPathMap.get(targetId);
    vaultPathMap.delete(targetId);
    const unlinked = unlinkIfManagedVaultCopy(removed, localPath);
    saveHubVaultIndex();
    broadcastVaultSync(null);
    pushState();
    return { ok: true, removedId: targetId, unlinked, isManagedCopy: Boolean(removed?.isManagedCopy) };
  }

  function pickUniqueDestPath(dirPath, rawName) {
    mkdirSync(dirPath, { recursive: true });
    const safeName = sanitizeVaultFileName(rawName);
    const ext = extname(safeName);
    const stem = ext ? safeName.slice(0, safeName.length - ext.length) : safeName;
    let candidate = join(dirPath, safeName);
    let n = 1;
    while (existsSync(candidate) || existsSync(`${candidate}.part`)) {
      candidate = join(dirPath, `${stem}-${n}${ext}`);
      n += 1;
    }
    return candidate;
  }

  function readCfg() {
    const raw = getConfig() || {};
    return {
      enabled: raw.enabled !== false,
      role: raw.role === 'satellite' ? 'satellite' : 'hub',
      deviceId: String(raw.deviceId || 'local'),
      deviceName: String(raw.deviceName || os.hostname() || 'hdd-node'),
      hubHost: String(raw.hubHost || '100.103.45.69').trim(),
      port: Number(raw.port) || 17432,
      peerEdge: raw.peerEdge === 'right' ? 'right' : 'left',
      pairToken: String(raw.pairToken || '').trim().toUpperCase(),
      remoteTts: raw.remoteTts !== false,
      remoteDrop: raw.remoteDrop !== false,
      autoUpdate: raw.autoUpdate !== false,
    };
  }

  function refreshLocalCodeManifest() {
    if (!repoRoot) {
      localCodeManifest = null;
      return null;
    }
    localCodeManifest = scanSyncManifest(repoRoot);
    return localCodeManifest;
  }

  async function collectValidatedPayloads(relPaths) {
    if (!repoRoot || !Array.isArray(relPaths) || !relPaths.length) return [];
    const valid = [];
    for (const rel of relPaths) {
      const p = readSyncFilePayload(repoRoot, rel);
      if (!p) continue;
      const check = await validateSyncBuffer(Buffer.from(p.contentBase64, 'base64'), p.relPath);
      if (check.ok) valid.push(p);
    }
    return valid;
  }

  function sendCodeBundle(targetWs, payloads, optsBundle = {}) {
    if (!Array.isArray(payloads) || !payloads.length) return 0;
    const cfg = readCfg();
    const maxChunkB64 = Math.round(1.5 * 1024 * 1024);
    const chunks = [];
    let cur = [];
    let curBytes = 0;
    for (const p of payloads) {
      const sz = String(p?.contentBase64 || '').length;
      if (cur.length > 0 && curBytes + sz > maxChunkB64) {
        chunks.push(cur);
        cur = [];
        curBytes = 0;
      }
      cur.push(p);
      curBytes += sz;
    }
    if (cur.length > 0) chunks.push(cur);

    let sent = 0;
    for (const chunk of chunks) {
      const pkt = {
        type: 'code-sync-bundle',
        reason: String(optsBundle.reason || 'live-edit'),
        manualForce: Boolean(optsBundle.manualForce),
        fromDeviceId: cfg.deviceId,
        fromDeviceName: cfg.deviceName,
        files: chunk,
      };
      if (targetWs && typeof targetWs.sendJson === 'function') {
        if (targetWs.isOpen()) {
          targetWs.sendJson(pkt);
          sent += chunk.length;
        }
      } else if (cfg.role === 'hub') {
        broadcastToPeers(pkt);
        sent += chunk.length;
      } else if (clientWs && clientWs.isOpen()) {
        clientWs.sendJson(pkt);
        sent += chunk.length;
      }
    }
    return sent;
  }

  function handlePeerManifest(msg, replyWs) {
    const manifest = msg?.manifest;
    const cfg = readCfg();
    if (manifest && typeof manifest === 'object') {
      peerCodeRevision = String(manifest.revisionHash || '');
      peerCodeFileCount = Number(manifest.fileCount || manifest.files?.length || 0);
    }
    const localM = refreshLocalCodeManifest();
    if (!repoRoot || !manifest || !Array.isArray(manifest.files)) {
      pushState();
      return;
    }
    if (!msg?.isReply && replyWs && replyWs.isOpen()) {
      replyWs.sendJson({
        type: 'code-manifest',
        isReply: true,
        manifest: localM,
        manualForce: Boolean(msg?.manualForce),
      });
    }
    const diff = computeManifestDiff(localM, manifest);
    if ((cfg.autoUpdate || msg?.manualForce) && diff.toPush.length > 0) {
      collectValidatedPayloads(diff.toPush)
        .then((payloads) => {
          if (!payloads.length || !replyWs || !replyWs.isOpen()) return;
          const count = sendCodeBundle(replyWs, payloads, {
            reason: msg?.manualForce ? 'manual-sync' : 'catchup',
            manualForce: Boolean(msg?.manualForce),
          });
          if (count > 0) {
            lastCodeSync = {
              at: Date.now(),
              direction: 'out',
              fromDeviceName: cfg.deviceName,
              files: payloads.map((p) => p.relPath),
              revisionHash: localM?.revisionHash || '',
              ok: true,
              error: '',
              needsNativeRebuild: false,
            };
            pushState();
          }
        })
        .catch(() => {});
    } else {
      pushState();
    }
  }

  function handleIncomingCodeBundle(msg, replyWs) {
    const incomingFiles = Array.isArray(msg?.files) ? msg.files : [];
    if (!repoRoot || !incomingFiles.length) return;
    const cfg = readCfg();
    if (!cfg.autoUpdate && !msg?.manualForce) {
      lastCodeSync = {
        at: Date.now(),
        direction: 'pending',
        fromDeviceName: String(msg.fromDeviceName || 'máy kia'),
        files: incomingFiles.map((f) => String(f?.relPath || '')).filter(Boolean),
        revisionHash: localCodeManifest?.revisionHash || '',
        ok: true,
        skippedAuto: true,
        error: '',
        needsNativeRebuild: false,
      };
      pushState();
      return;
    }

    codeSyncQueue = codeSyncQueue
      .then(async () => {
        if (codeWatcher) {
          for (const f of incomingFiles) {
            if (f?.relPath && f?.sha256) codeWatcher.markApplied(f.relPath, f.sha256, 3500);
          }
        }
        const res = await applyIncomingSyncBundle(repoRoot, incomingFiles, {
          backupDir: join(os.tmpdir(), 'fairy-hdd-sync-backup'),
        });
        const localM = refreshLocalCodeManifest();
        if (codeWatcher) codeWatcher.refreshKnown();

        const applied = Array.isArray(res?.applied) ? res.applied : [];
        const srcName = String(msg.fromDeviceName || 'máy kia');
        lastCodeSync = {
          at: Date.now(),
          direction: 'in',
          fromDeviceName: srcName,
          files: applied,
          revisionHash: localM?.revisionHash || '',
          needsUiReload: Boolean(res?.needsUiReload),
          needsEngineRestart: Boolean(res?.needsEngineRestart),
          needsNativeRebuild: Boolean(res?.needsNativeRebuild),
          ok: Boolean(res?.ok),
          error: res?.ok ? '' : String(res?.detail || res?.error || 'sync_failed'),
        };

        if (replyWs && replyWs.isOpen()) {
          replyWs.sendJson({
            type: 'code-sync-ack',
            ok: Boolean(res?.ok),
            applied,
            revisionHash: localM?.revisionHash || '',
            needsUiReload: Boolean(res?.needsUiReload),
            needsEngineRestart: Boolean(res?.needsEngineRestart),
            needsNativeRebuild: Boolean(res?.needsNativeRebuild),
            error: lastCodeSync.error,
            fromDeviceName: cfg.deviceName,
          });
        }

        if (res?.ok && applied.length > 0) {
          const nativeHint = res.needsNativeRebuild ? ' (có tệp Rust cần build lại trên máy này)' : '';
          emitButlerEvent({
            kind: 'peer-code-synced',
            mood: 'smug',
            applied,
            needsUiReload: Boolean(res.needsUiReload),
            needsEngineRestart: Boolean(res.needsEngineRestart),
            needsNativeRebuild: Boolean(res.needsNativeRebuild),
            fromDeviceName: srcName,
            quip: `— Ting~ Đã đồng bộ ${applied.length} tệp cập nhật từ ${srcName}${nativeHint}.`,
            chip: `🔄 +${applied.length} MÃ`,
          });
          if (onCodeApplied) onCodeApplied({ ...res, fromDeviceName: srcName });
        } else if (!res?.ok) {
          emitButlerEvent({
            kind: 'peer-code-synced',
            mood: 'alert',
            ok: false,
            error: lastCodeSync.error,
            fromDeviceName: srcName,
            quip: `Từ chối gói cập nhật từ ${srcName}: ${lastCodeSync.error || 'lỗi cú pháp'}.`,
            chip: '⚠ LỖI MÃ',
          });
        }
        pushState();
      })
      .catch(() => {});
  }

  function handleCodeSyncRequest(msg, replyWs) {
    if (!repoRoot || !replyWs || !replyWs.isOpen()) return;
    const cfg = readCfg();
    const localM = refreshLocalCodeManifest();
    const targetPaths = msg?.all
      ? (localM?.files || []).map((f) => f.relPath)
      : (Array.isArray(msg?.paths) ? msg.paths : []);
    if (!targetPaths.length) return;
    collectValidatedPayloads(targetPaths)
      .then((payloads) => {
        if (!payloads.length || !replyWs.isOpen()) return;
        sendCodeBundle(replyWs, payloads, {
          reason: 'request',
          manualForce: Boolean(msg?.manualForce),
        });
        lastCodeSync = {
          at: Date.now(),
          direction: 'out',
          fromDeviceName: cfg.deviceName,
          files: payloads.map((p) => p.relPath),
          revisionHash: localM?.revisionHash || '',
          ok: true,
          error: '',
          needsNativeRebuild: false,
        };
        pushState();
      })
      .catch(() => {});
  }

  function handleCodeSyncAck(msg) {
    if (msg?.revisionHash) peerCodeRevision = String(msg.revisionHash);
    const applied = Array.isArray(msg?.applied) ? msg.applied : [];
    const peerName = String(msg?.fromDeviceName || 'máy kia');
    if (msg?.ok && applied.length > 0) {
      lastCodeSync = {
        ...(lastCodeSync || {}),
        at: Date.now(),
        direction: 'out',
        fromDeviceName: peerName,
        files: applied,
        revisionHash: localCodeManifest?.revisionHash || '',
        needsNativeRebuild: Boolean(msg.needsNativeRebuild),
        ok: true,
        error: '',
      };
      const nativeHint = msg.needsNativeRebuild ? ' (cần cargo build bên máy kia)' : '';
      emitButlerEvent({
        kind: 'peer-code-ack',
        mood: 'smug',
        applied,
        needsNativeRebuild: Boolean(msg.needsNativeRebuild),
        toDeviceName: peerName,
        quip: `— Ting~ ${peerName} đã tự cập nhật ${applied.length} tệp mới${nativeHint}.`,
        chip: '✅ MÁY KIA NẠP',
      });
    } else if (msg && msg.ok === false) {
      lastCodeSync = {
        ...(lastCodeSync || {}),
        at: Date.now(),
        ok: false,
        error: String(msg.error || 'peer_apply_failed'),
      };
    }
    pushState();
  }

  function handleCodeSyncWsMessage(msg, replyWs) {
    if (!msg || typeof msg !== 'object') return false;
    if (msg.type === 'code-manifest') {
      handlePeerManifest(msg, replyWs);
      return true;
    }
    if (msg.type === 'code-sync-bundle') {
      handleIncomingCodeBundle(msg, replyWs);
      return true;
    }
    if (msg.type === 'code-sync-request') {
      handleCodeSyncRequest(msg, replyWs);
      return true;
    }
    if (msg.type === 'code-sync-ack') {
      handleCodeSyncAck(msg);
      return true;
    }
    return false;
  }

  function stopCodeWatcher() {
    if (codeWatcher) {
      codeWatcher.stop();
      codeWatcher = null;
    }
  }

  function startCodeWatcher() {
    stopCodeWatcher();
    const cfg = readCfg();
    if (!started || !repoRoot || !cfg.enabled || !cfg.autoUpdate) return;
    refreshLocalCodeManifest();
    codeWatcher = createCodeWatcher(repoRoot, {
      debounceMs: codeWatchDebounceMs,
      onChanged: (payloads) => {
        if (!started || !payloads.length) return;
        const cfgNow = readCfg();
        const localM = refreshLocalCodeManifest();
        if (!cfgNow.autoUpdate || !isConnected()) return;
        const count = sendCodeBundle(null, payloads, { reason: 'live-edit', manualForce: false });
        if (count > 0) {
          lastCodeSync = {
            at: Date.now(),
            direction: 'out',
            fromDeviceName: cfgNow.deviceName,
            files: payloads.map((p) => p.relPath),
            revisionHash: localM?.revisionHash || '',
            ok: true,
            error: '',
            needsNativeRebuild: payloads.some((p) => p.kind === 'native'),
          };
          pushState();
        }
      },
    });
  }

  function ensureDefaultOwners() {
    const cfg = readCfg();
    if (!owners.fairy) owners.fairy = cfg.role === 'hub' ? cfg.deviceId : (hubInfo.deviceId || cfg.deviceId);
    if (!owners.youkai) owners.youkai = cfg.role === 'hub' ? cfg.deviceId : (hubInfo.deviceId || cfg.deviceId);
  }

  function getActivePeer() {
    for (const p of peers.values()) {
      if (p && p.ws && p.ws.isOpen()) return p;
    }
    return null;
  }

  function isConnected() {
    const cfg = readCfg();
    if (!cfg.enabled) return false;
    if (cfg.role === 'hub') return Boolean(getActivePeer());
    return Boolean(lastConnected && clientWs && clientWs.isOpen());
  }

  function isSatelliteConfigured(cfg = readCfg()) {
    return Boolean(cfg.enabled && cfg.role === 'satellite' && cfg.hubHost && cfg.pairToken);
  }

  function isPersonaLocal(persona) {
    const cfg = readCfg();
    const p = persona === 'youkai' ? 'youkai' : 'fairy';
    if (isSatelliteConfigured(cfg)) {
      if (!satelliteHandshaked) return false;
      if (!isConnected()) return !satelliteGraceActive;
      ensureDefaultOwners();
      return owners[p] === cfg.deviceId;
    }
    if (!isConnected()) return true;
    ensureDefaultOwners();
    return owners[p] === cfg.deviceId;
  }

  function hasLocalAny() {
    return isPersonaLocal('fairy') || isPersonaLocal('youkai');
  }

  function shouldUseRemoteTts() {
    const cfg = readCfg();
    return Boolean(cfg.enabled && cfg.role === 'satellite' && cfg.remoteTts && isConnected());
  }

  function shouldForwardDropToHub() {
    const cfg = readCfg();
    return Boolean(cfg.enabled && cfg.role === 'satellite' && cfg.remoteDrop && isConnected());
  }

  function broadcastToPeers(msg, excludeDeviceId = '') {
    for (const peer of peers.values()) {
      if (peer && peer.ws && peer.ws.isOpen() && peer.deviceId !== excludeDeviceId) {
        peer.ws.sendJson(msg);
      }
    }
  }

  function sendPortalEventToDevice(targetDeviceId, ev) {
    const cfg = readCfg();
    if (targetDeviceId === cfg.deviceId) {
      if (ev.type === 'portal-arrive') {
        if (ev.duoMode === true && onSyncDuoMode) onSyncDuoMode(true);
        emitButlerEvent({
          kind: 'peer-portal-arrive',
          mood: 'smug',
          persona: ev.persona,
          entryEdge: ev.entryEdge,
          yRatio: ev.yRatio,
          fromDeviceName: ev.fromDeviceName || 'máy kia',
          quip: ev.persona === 'youkai'
            ? 'Hừm~ Youkai đã tiếp quản màn hình này rồi nhé, Master.'
            : `— Ting~ Đã vượt Cổng Hollow từ ${ev.fromDeviceName || 'máy kia'} sang đây, thưa Master.`,
        });
      } else if (ev.type === 'portal-depart') {
        emitButlerEvent({
          kind: 'peer-portal-depart',
          mood: 'idle',
          persona: ev.persona,
          exitEdge: ev.exitEdge,
          yRatio: ev.yRatio,
          dashDurationMs: Number(ev.dashDurationMs) || 0,
          toDeviceName: ev.toDeviceName || 'máy kia',
          quip: `— Đã dịch chuyển ${ev.persona === 'youkai' ? 'Youkai' : 'Fairy'} sang ${ev.toDeviceName || 'máy kia'}.`,
        });
      } else if (ev.type === 'portal-summon-pending') {
        emitButlerEvent({
          kind: 'peer-summon-pending',
          mood: 'idle',
          persona: ev.persona || 'both',
          entryEdge: ev.entryEdge,
          yRatio: Number(ev.yRatio) || 0.5,
          dashDurationMs: Number(ev.dashDurationMs) || 0,
          fromDeviceName: ev.fromDeviceName || 'máy kia',
        });
      }
      return;
    }
    const peer = peers.get(targetDeviceId);
    if (peer && peer.ws && peer.ws.isOpen()) {
      peer.ws.sendJson(ev);
    }
  }

  function applyHubPortalJump({ persona = 'both', fromEdge, yRatio = 0.5, sourceDeviceId, targetDeviceId }) {
    const cfg = readCfg();
    ensureDefaultOwners();
    const cleanPersona = persona === 'fairy' || persona === 'youkai' ? persona : 'both';
    const curOwner = owners[cleanPersona === 'youkai' ? 'youkai' : 'fairy'] || cfg.deviceId;
    const activePeer = getActivePeer();
    const srcId = sourceDeviceId || curOwner;
    let dstId = targetDeviceId;
    if (!dstId) {
      dstId = srcId === cfg.deviceId ? (activePeer?.deviceId || '') : cfg.deviceId;
    }
    if (!dstId || dstId === srcId) {
      return { ok: false, error: 'no_connected_peer' };
    }

    const srcName = srcId === cfg.deviceId ? cfg.deviceName : (peers.get(srcId)?.deviceName || 'Satellite');
    const dstName = dstId === cfg.deviceId ? cfg.deviceName : (peers.get(dstId)?.deviceName || 'Satellite');
    const exitEdge = fromEdge === 'left' || fromEdge === 'right'
      ? fromEdge
      : (srcId === cfg.deviceId ? cfg.peerEdge : (peers.get(srcId)?.peerEdge || oppositeEdge(cfg.peerEdge)));
    const dstPrefEdge = dstId === cfg.deviceId ? cfg.peerEdge : (peers.get(dstId)?.peerEdge || oppositeEdge(exitEdge));
    const entryEdge = dstPrefEdge || oppositeEdge(exitEdge);

    if (cleanPersona === 'both') {
      owners.fairy = dstId;
      owners.youkai = dstId;
    } else {
      owners[cleanPersona] = dstId;
    }

    const safeY = Math.min(0.92, Math.max(0.08, Number(yRatio) || 0.5));
    broadcastToPeers({ type: 'owners-sync', owners });
    sendPortalEventToDevice(srcId, {
      type: 'portal-depart',
      persona: cleanPersona,
      exitEdge,
      yRatio: safeY,
      toDeviceId: dstId,
      toDeviceName: dstName,
      owners,
    });
    sendPortalEventToDevice(dstId, {
      type: 'portal-arrive',
      persona: cleanPersona,
      entryEdge,
      yRatio: safeY,
      fromDeviceId: srcId,
      fromDeviceName: srcName,
      owners,
    });
    pushState();
    return { ok: true, owners: { ...owners }, targetDeviceId: dstId, toDeviceName: dstName };
  }

  function applyHubRecall({ persona = 'both', targetDeviceId, yRatio = 0.5 }) {
    const cfg = readCfg();
    ensureDefaultOwners();
    const dstId = targetDeviceId || cfg.deviceId;
    const cleanPersona = persona === 'fairy' || persona === 'youkai' ? persona : 'both';
    const prevFairy = owners.fairy;
    const prevYoukai = owners.youkai;
    const prevRemote = prevFairy !== dstId ? prevFairy : (prevYoukai !== dstId ? prevYoukai : '');
    if (!prevRemote || prevRemote === dstId) {
      return { ok: true, alreadyLocal: true, owners: { ...owners } };
    }

    const dstPrefEdge = dstId === cfg.deviceId ? cfg.peerEdge : (peers.get(dstId)?.peerEdge || oppositeEdge(cfg.peerEdge));
    const srcPrefEdge = prevRemote === cfg.deviceId ? cfg.peerEdge : (peers.get(prevRemote)?.peerEdge || oppositeEdge(dstPrefEdge));
    const exitEdge = srcPrefEdge === 'left' || srcPrefEdge === 'right' ? srcPrefEdge : oppositeEdge(dstPrefEdge);
    const entryEdge = dstPrefEdge === 'left' || dstPrefEdge === 'right' ? dstPrefEdge : oppositeEdge(exitEdge);
    const srcName = prevRemote === cfg.deviceId ? cfg.deviceName : (peers.get(prevRemote)?.deviceName || 'máy kia');
    const dstName = dstId === cfg.deviceId ? cfg.deviceName : (peers.get(dstId)?.deviceName || 'Satellite');
    const safeY = Math.min(0.88, Math.max(0.12, Number(yRatio) || 0.5));

    clearTimeout(pendingRecallTimer);
    pendingRecallTimer = null;

    const finishHandoff = () => {
      clearTimeout(pendingRecallTimer);
      pendingRecallTimer = null;
      if (!started) return;
      if (cleanPersona === 'both') {
        owners.fairy = dstId;
        owners.youkai = dstId;
      } else {
        owners[cleanPersona] = dstId;
      }
      broadcastToPeers({ type: 'owners-sync', owners });
      sendPortalEventToDevice(dstId, {
        type: 'portal-arrive',
        persona: cleanPersona,
        entryEdge,
        yRatio: safeY,
        fromDeviceId: prevRemote,
        fromDeviceName: srcName,
        owners,
      });
      pushState();
    };

    sendPortalEventToDevice(prevRemote, {
      type: 'portal-depart',
      persona: cleanPersona,
      exitEdge,
      yRatio: safeY,
      dashDurationMs: summonTransitMs,
      toDeviceId: dstId,
      toDeviceName: dstName,
      ...(summonTransitMs > 0 ? {} : { owners }),
    });

    if (summonTransitMs > 0) {
      sendPortalEventToDevice(dstId, {
        type: 'portal-summon-pending',
        persona: cleanPersona,
        entryEdge,
        yRatio: safeY,
        dashDurationMs: summonTransitMs,
        fromDeviceId: prevRemote,
        fromDeviceName: srcName,
      });
      pendingRecallTimer = setTimeout(finishHandoff, summonTransitMs);
      if (typeof pendingRecallTimer.unref === 'function') pendingRecallTimer.unref();
      return { ok: true, inTransit: true, dashDurationMs: summonTransitMs, owners: { ...owners } };
    }

    finishHandoff();
    return { ok: true, owners: { ...owners } };
  }

  function applyHubSplitDuo({ primaryDeviceId }) {
    const cfg = readCfg();
    const peer = getActivePeer();
    if (!peer) return { ok: false, error: 'no_connected_peer' };
    const fairyDev = primaryDeviceId || cfg.deviceId;
    const youkaiDev = fairyDev === cfg.deviceId ? peer.deviceId : cfg.deviceId;
    owners.fairy = fairyDev;
    owners.youkai = youkaiDev;

    if (onSyncDuoMode) {
      try { onSyncDuoMode(true); } catch {}
    }
    broadcastToPeers({ type: 'owners-sync', owners, duoMode: true });
    sendPortalEventToDevice(youkaiDev, {
      type: 'portal-arrive',
      persona: 'youkai',
      duoMode: true,
      entryEdge: youkaiDev === cfg.deviceId ? cfg.peerEdge : (peer.peerEdge || oppositeEdge(cfg.peerEdge)),
      yRatio: 0.52,
      fromDeviceName: fairyDev === cfg.deviceId ? cfg.deviceName : peer.deviceName,
      owners,
    });
    pushState();
    if (onSplitDuoActivated) {
      try {
        onSplitDuoActivated({
          fairyDeviceId: fairyDev,
          youkaiDeviceId: youkaiDev,
          owners: { ...owners },
        });
      } catch {}
    }
    return { ok: true, owners: { ...owners } };
  }

  function startHubServer() {
    const cfg = readCfg();
    if (!cfg.enabled || cfg.role !== 'hub') return;
    if (httpServer) return;

    const targetIp = bindHostOverride || detectTailscaleIp();
    if (!targetIp) {
      bindError = 'Chưa phát hiện IP Tailscale (100.x). Hãy bật Tailscale trên PC.';
      actualBindHost = '';
      if (!hostRetryTimer) {
        hostRetryTimer = setTimeout(() => {
          hostRetryTimer = null;
          if (started) startHubServer();
        }, 12_000);
      }
      pushState();
      return;
    }

    bindError = '';
    owners = { fairy: cfg.deviceId, youkai: cfg.deviceId };
    hubInfo = { deviceId: cfg.deviceId, deviceName: cfg.deviceName, peerEdge: cfg.peerEdge };
    ensureHubVaultLoaded();

    const srv = http.createServer(async (req, res) => {
      const liveCfg = readCfg();
      const corsHeaders = buildCorsHeaders(req);
      const sendJson = (status, obj, extra = {}) => {
        if (res.headersSent || res.writableEnded) return;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders, ...extra });
        res.end(JSON.stringify(obj));
      };

      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...corsHeaders, 'Access-Control-Max-Age': '600' });
        res.end();
        return;
      }

      const token = extractTokenFromReq(req);
      if (!verifyToken(liveCfg.pairToken, token)) {
        sendJson(401, { ok: false, error: 'unauthorized' });
        return;
      }

      let parsedUrl;
      try {
        parsedUrl = new URL(req.url || '/', 'http://localhost');
      } catch {
        parsedUrl = { pathname: '/', searchParams: new URLSearchParams() };
      }
      const urlPath = parsedUrl.pathname;

      if (req.method === 'GET' && urlPath === '/api/peer/ping') {
        ensureDefaultOwners();
        sendJson(200, {
          ok: true,
          deviceId: liveCfg.deviceId,
          deviceName: liveCfg.deviceName,
          platform: process.platform,
          tailscaleIp: targetIp,
          port: liveCfg.port,
          owners,
          peers: Array.from(peers.values()).map((p) => ({
            deviceId: p.deviceId,
            deviceName: p.deviceName,
            platform: p.platform,
            ip: p.ip,
          })),
        });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/peer/vault/list') {
        sendJson(200, {
          ok: true,
          items: publicVaultList(),
          activeTransfer: activeTransfer ? { ...activeTransfer } : null,
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/peer/vault/upload') {
        try {
          req.setTimeout(0);
          res.setTimeout(0);
        } catch {}
        const rawName = parsedUrl.searchParams.get('name') || req.headers['x-hdd-filename'] || 'upload.bin';
        const safeName = sanitizeVaultFileName(rawName);
        const fromId = String(parsedUrl.searchParams.get('fromId') || liveCfg.deviceId).slice(0, 64);
        const fromName = String(parsedUrl.searchParams.get('from') || parsedUrl.searchParams.get('fromName') || liveCfg.deviceName || 'Peer').slice(0, 64);
        const expectedSize = Number(req.headers['content-length'] || req.headers['x-hdd-size'] || parsedUrl.searchParams.get('size') || 0) || 0;
        const uploadId = `u-${randomBytes(4).toString('hex')}`;
        const destPath = pickUniqueDestPath(vaultDir, `${uploadId}-${safeName}`);
        const partPath = `${destPath}.part`;

        let ws;
        try {
          ws = createWriteStream(partPath);
        } catch (err) {
          sendJson(500, { ok: false, error: err?.message || 'open_part_failed' });
          return;
        }

        let bytesReceived = 0;
        let reqEnded = false;
        let failed = false;

        const failUpload = (errMsg = 'upload_aborted', status = 499) => {
          if (failed) return;
          failed = true;
          try { req.unpipe(ws); } catch {}
          try { ws.destroy(); } catch {}
          try { if (existsSync(partPath)) unlinkSync(partPath); } catch {}
          updateTransferProgress(null);
          sendJson(status, { ok: false, error: errMsg });
        };

        updateTransferProgress({
          id: uploadId,
          name: safeName,
          direction: 'upload',
          bytesDone: 0,
          bytesTotal: expectedSize,
        }, true);

        req.on('data', (chunk) => {
          if (failed) return;
          bytesReceived += chunk.length;
          updateTransferProgress({
            id: uploadId,
            name: safeName,
            direction: 'upload',
            bytesDone: bytesReceived,
            bytesTotal: expectedSize || bytesReceived,
          });
        });
        req.on('end', () => { reqEnded = true; });
        req.on('aborted', () => failUpload('upload_aborted', 499));
        req.on('close', () => {
          if (!reqEnded && !failed) failUpload('upload_closed', 499);
        });
        req.on('error', (err) => failUpload(err?.message || 'req_error', 400));
        ws.on('error', (err) => failUpload(err?.message || 'write_error', 500));

        ws.on('finish', () => {
          if (failed) return;
          if (!reqEnded) {
            failUpload('upload_incomplete', 499);
            return;
          }
          try {
            renameSync(partPath, destPath);
          } catch (err) {
            failUpload(err?.message || 'rename_failed', 500);
            return;
          }
          updateTransferProgress(null);
          const item = registerHubVaultFile({
            localPath: destPath,
            name: safeName,
            size: bytesReceived,
            fromDeviceId: fromId,
            fromDeviceName: fromName,
            isManagedCopy: true,
          });
          sendJson(201, { ok: true, item });
        });

        req.pipe(ws);
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/peer/vault/item') {
        try {
          const body = await readJsonBody(req, MAX_HTTP_VAULT_ITEM_BYTES);
          const item = await ingestHubVaultItemPayload(body, {
            fromDeviceId: liveCfg.deviceId,
            fromDeviceName: liveCfg.deviceName || 'Peer',
          });
          if (!item) {
            sendJson(400, { ok: false, error: 'empty_vault_data' });
            return;
          }
          sendJson(201, { ok: true, item });
        } catch (err) {
          sendJson(400, { ok: false, error: err?.message || 'bad_vault_item' });
        }
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/api/peer/vault/download/')) {
        ensureHubVaultLoaded();
        let targetId = '';
        try {
          targetId = decodeURIComponent(urlPath.slice('/api/peer/vault/download/'.length)).trim();
        } catch {}
        const item = vaultItems.find((it) => it.id === targetId);
        const filePath = item ? vaultPathMap.get(targetId) : '';
        if (!item || !filePath || !existsSync(filePath)) {
          sendJson(404, { ok: false, error: 'vault_item_not_found' });
          return;
        }
        let st;
        try {
          st = statSync(filePath);
        } catch {
          sendJson(404, { ok: false, error: 'stat_failed' });
          return;
        }
        try {
          req.setTimeout(0);
          res.setTimeout(0);
        } catch {}
        const asciiName = item.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(st.size),
          'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(item.name)}`,
          'Cache-Control': 'no-store',
          ...corsHeaders,
        });
        const rs = createReadStream(filePath);
        rs.on('error', () => {
          try { res.destroy(); } catch {}
        });
        req.on('close', () => {
          try { rs.destroy(); } catch {}
        });
        rs.pipe(res);
        return;
      }

      if (req.method === 'DELETE' && urlPath.startsWith('/api/peer/vault/')) {
        let targetId = '';
        try {
          targetId = decodeURIComponent(urlPath.slice('/api/peer/vault/'.length)).trim();
        } catch {}
        if (!targetId || targetId === 'list' || targetId === 'upload' || targetId.startsWith('download/')) {
          sendJson(404, { ok: false, error: 'not_found' });
          return;
        }
        const delRes = deleteHubVaultItem(targetId);
        if (!delRes.ok) {
          sendJson(404, delRes);
          return;
        }
        sendJson(200, delRes);
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/api/peer/voice/')) {
        const fileName = urlPath.slice('/api/peer/voice/'.length);
        if (!voiceDir || !/^[A-Za-z0-9_-]+\.wav$/i.test(fileName)) {
          res.writeHead(404, corsHeaders);
          res.end('Not found');
          return;
        }
        const filePath = join(voiceDir, fileName);
        if (!existsSync(filePath)) {
          res.writeHead(404, corsHeaders);
          res.end('Not found');
          return;
        }
        try {
          const data = readFileSync(filePath);
          res.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': String(data.length),
            'Cache-Control': 'no-cache',
            ...corsHeaders,
          });
          res.end(data);
        } catch {
          res.writeHead(500, corsHeaders);
          res.end('Read error');
        }
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/peer/tts') {
        if (!synthesizeWavForPeer) {
          sendJson(503, { ok: false, error: 'tts_unsupported' });
          return;
        }
        try {
          const body = await readJsonBody(req, 16 * 1024);
          const ttsRes = await synthesizeWavForPeer(body);
          if (!ttsRes || !ttsRes.ok || !Buffer.isBuffer(ttsRes.wavBuffer)) {
            sendJson(502, { ok: false, error: ttsRes?.error || 'tts_failed' });
            return;
          }
          res.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': String(ttsRes.wavBuffer.length),
            'X-HDD-SeedVC': ttsRes.seedvc ? '1' : '0',
            ...corsHeaders,
          });
          res.end(ttsRes.wavBuffer);
        } catch (err) {
          sendJson(400, { ok: false, error: err?.message || 'bad_request' });
        }
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/peer/drop') {
        if (!handleRemoteDrop) {
          sendJson(503, { ok: false, error: 'drop_unsupported' });
          return;
        }
        try {
          const body = await readJsonBody(req, MAX_HTTP_DROP_BYTES);
          let effectivePayload = body;
          const vId = String(body?.vaultItemId || '').trim();
          if (vId) {
            ensureHubVaultLoaded();
            const vItem = vaultItems.find((it) => it.id === vId);
            const vPath = vaultPathMap.get(vId);
            if (!vItem) {
              sendJson(404, { ok: false, error: 'vault_item_not_found' });
              return;
            }
            if (vItem.kind === 'link') {
              effectivePayload = { ...body, url: vItem.url, text: vItem.content || vItem.url, target: 'chat' };
            } else if (vItem.kind === 'text') {
              effectivePayload = { ...body, text: vItem.content || vItem.name, target: 'chat' };
            } else if (vPath && existsSync(vPath)) {
              effectivePayload = { ...body, paths: [vPath], target: 'chat' };
            } else {
              sendJson(404, { ok: false, error: 'vault_file_missing' });
              return;
            }
          }
          const result = await handleRemoteDrop(effectivePayload);
          sendJson(200, { ok: Boolean(result?.ok !== false), result });
        } catch (err) {
          sendJson(400, { ok: false, error: err?.message || 'drop_failed' });
        }
        return;
      }

      sendJson(404, { ok: false, error: 'not_found' });
    });
    srv.requestTimeout = 0;

    srv.on('upgrade', (req, socket, head) => {
      const liveCfg = readCfg();
      const urlPath = (req.url || '/').split('?')[0];
      const upgradeHdr = String(req.headers?.upgrade || '').toLowerCase();
      const wsKey = String(req.headers?.['sec-websocket-key'] || '').trim();
      const token = extractTokenFromReq(req);

      if (urlPath !== '/ws/peer' || upgradeHdr !== 'websocket' || !wsKey || !verifyToken(liveCfg.pairToken, token)) {
        try {
          socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
          socket.destroy();
        } catch {}
        return;
      }

      const accept = createHash('sha1').update(`${wsKey}${WS_GUID}`, 'utf8').digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
      );

      let registeredId = '';
      const ws = wrapWsSocket(socket, false, {
        initialHead: head,
        onMessage: (msg) => {
          if (msg.__pong) return;
          if (msg.type === 'hello') {
            const devId = String(msg.deviceId || `sat-${randomBytes(3).toString('hex')}`).slice(0, 32);
            registeredId = devId;
            if (disconnectTimers.has(devId)) {
              clearTimeout(disconnectTimers.get(devId));
              disconnectTimers.delete(devId);
            }
            const prev = peers.get(devId);
            if (prev && prev.ws && prev.ws !== ws) {
              try { prev.ws.close(); } catch {}
            }
            peers.set(devId, {
              deviceId: devId,
              deviceName: String(msg.deviceName || 'MacBook').slice(0, 48),
              platform: String(msg.platform || 'darwin'),
              ip: String(msg.ip || req.socket?.remoteAddress || ''),
              peerEdge: msg.peerEdge === 'right' ? 'right' : 'left',
              ws,
              connectedAt: Date.now(),
            });
            ensureDefaultOwners();
            const hubManifest = refreshLocalCodeManifest();
            ws.sendJson({
              type: 'welcome',
              hubDeviceId: liveCfg.deviceId,
              hubDeviceName: liveCfg.deviceName,
              peerEdge: liveCfg.peerEdge,
              owners,
              hostState: hostStateSnapshot,
              vaultItems: publicVaultList(),
              codeManifest: hubManifest,
            });
            if (msg.codeManifest) {
              handlePeerManifest({ manifest: msg.codeManifest, isReply: true }, ws);
            } else {
              pushState();
            }
            return;
          }

          if (handleCodeSyncWsMessage(msg, ws)) return;

          if (msg.type === 'ping-rtt') {
            ws.sendJson({ type: 'pong-rtt', ts: msg.ts });
            return;
          }

          if (msg.type === 'portal-jump') {
            applyHubPortalJump({
              persona: msg.persona,
              fromEdge: msg.fromEdge,
              yRatio: msg.yRatio,
              sourceDeviceId: msg.sourceDeviceId || registeredId,
              targetDeviceId: msg.targetDeviceId || liveCfg.deviceId,
            });
            return;
          }

          if (msg.type === 'recall') {
            applyHubRecall({
              persona: msg.persona,
              targetDeviceId: msg.targetDeviceId || registeredId,
              yRatio: msg.yRatio,
            });
            return;
          }

          if (msg.type === 'split-duo') {
            applyHubSplitDuo({ primaryDeviceId: msg.primaryDeviceId || liveCfg.deviceId });
          }
        },
        onClose: () => {
          if (!registeredId) return;
          const existing = peers.get(registeredId);
          if (existing && existing.ws === ws) {
            peers.delete(registeredId);
            pushState();
            const timer = setTimeout(() => {
              disconnectTimers.delete(registeredId);
              if (peers.has(registeredId)) return;
              const cNow = readCfg();
              let changed = false;
              if (owners.fairy === registeredId) {
                owners.fairy = cNow.deviceId;
                changed = true;
              }
              if (owners.youkai === registeredId) {
                owners.youkai = cNow.deviceId;
                changed = true;
              }
              if (changed) pushState();
            }, disconnectFailsafeMs);
            if (typeof timer.unref === 'function') timer.unref();
            disconnectTimers.set(registeredId, timer);
          }
        },
      });
    });

    srv.on('error', (err) => {
      bindError = err?.message || 'listen_failed';
      try { srv.close(); } catch {}
      if (httpServer === srv) httpServer = null;
      actualBindHost = '';
      pushState();
      if (started && !hostRetryTimer) {
        hostRetryTimer = setTimeout(() => {
          hostRetryTimer = null;
          if (started) startHubServer();
        }, 6000);
      }
    });

    srv.listen(cfg.port, targetIp, () => {
      actualBindHost = targetIp;
      bindError = '';
      pushState();
    });
    httpServer = srv;
  }

  function clearClientTimers() {
    clearTimeout(clientConnectTimer);
    clientConnectTimer = null;
    clearInterval(clientPingTimer);
    clientPingTimer = null;
  }

  function clearSatelliteStandbyTimers() {
    clearTimeout(satelliteHandshakeTimer);
    satelliteHandshakeTimer = null;
    clearTimeout(satelliteGraceTimer);
    satelliteGraceTimer = null;
  }

  function armSatelliteHandshake() {
    clearSatelliteStandbyTimers();
    satelliteGraceActive = false;
    satelliteHandshaked = false;
    if (satelliteHandshakeMs <= 0) {
      satelliteHandshaked = true;
      return;
    }
    satelliteHandshakeTimer = setTimeout(() => {
      satelliteHandshakeTimer = null;
      if (!started) return;
      if (!isConnected() && !satelliteHandshaked) {
        satelliteHandshaked = true;
        pushState();
      }
    }, satelliteHandshakeMs);
    if (typeof satelliteHandshakeTimer.unref === 'function') satelliteHandshakeTimer.unref();
  }

  function startSatelliteGrace() {
    clearTimeout(satelliteGraceTimer);
    satelliteGraceTimer = null;
    if (!started || !isSatelliteConfigured() || satelliteGraceMs <= 0) {
      satelliteGraceActive = false;
      return;
    }
    satelliteGraceActive = true;
    satelliteGraceTimer = setTimeout(() => {
      satelliteGraceTimer = null;
      satelliteGraceActive = false;
      if (!isConnected()) pushState();
    }, satelliteGraceMs);
    if (typeof satelliteGraceTimer.unref === 'function') satelliteGraceTimer.unref();
  }

  function scheduleClientReconnect() {
    const cfg = readCfg();
    if (!started || !cfg.enabled || cfg.role !== 'satellite' || !cfg.hubHost || !cfg.pairToken) return;
    if (clientConnectTimer) return;
    const wait = clientRetryDelayMs;
    clientRetryDelayMs = Math.min(10_000, Math.round(clientRetryDelayMs * 1.6));
    clientConnectTimer = setTimeout(() => {
      clientConnectTimer = null;
      connectSatelliteClient();
    }, wait);
    if (typeof clientConnectTimer.unref === 'function') clientConnectTimer.unref();
  }

  function downloadRemoteVoice(wavPath, msg) {
    const cfg = readCfg();
    if (!cfg.hubHost || !cfg.pairToken || !voiceDir || !wavPath) return;
    const url = `http://${cfg.hubHost}:${cfg.port}${wavPath}`;
    const req = http.get(url, { headers: { 'X-HDD-Token': cfg.pairToken }, timeout: 10_000 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          mkdirSync(voiceDir, { recursive: true });
          peerAudioSeq = (peerAudioSeq + 1) % 16;
          const localName = `peer-live-${peerAudioSeq}.wav`;
          writeFileSync(join(voiceDir, localName), Buffer.concat(chunks));
          emitSpeak({
            reqId: Number(msg.reqId) || 0,
            persona: msg.persona === 'youkai' ? 'youkai' : 'fairy',
            url: `/assets/voice/${localName}?t=${Date.now()}`,
            text: String(msg.text || ''),
            chunkIndex: Number(msg.chunkIndex) || 0,
            totalChunks: Number(msg.totalChunks) || 1,
            replaceQueue: Boolean(msg.replaceQueue),
          });
        } catch {}
      });
    });
    req.on('error', () => {});
    req.on('timeout', () => { try { req.destroy(); } catch {} });
  }

  function connectSatelliteClient() {
    const cfg = readCfg();
    if (!started || !cfg.enabled || cfg.role !== 'satellite' || !cfg.hubHost || !cfg.pairToken) return;
    if (clientWs && clientWs.isOpen()) return;

    const wsKey = randomBytes(16).toString('base64');
    const req = http.request({
      host: cfg.hubHost,
      port: cfg.port,
      path: '/ws/peer',
      method: 'GET',
      timeout: 5000,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': wsKey,
        'X-HDD-Token': cfg.pairToken,
      },
    });

    req.on('upgrade', (_res, socket, head) => {
      bindError = '';
      lastConnected = true;
      clientRetryDelayMs = 1500;
      const myIp = detectTailscaleIp();

      const ws = wrapWsSocket(socket, true, {
        initialHead: head,
        onMessage: (msg) => {
          if (msg.__pong) return;
          if (msg.type === 'welcome') {
            satelliteHandshaked = true;
            satelliteGraceActive = false;
            clearTimeout(satelliteHandshakeTimer);
            satelliteHandshakeTimer = null;
            clearTimeout(satelliteGraceTimer);
            satelliteGraceTimer = null;
            hubInfo = {
              deviceId: String(msg.hubDeviceId || ''),
              deviceName: String(msg.hubDeviceName || cfg.hubHost),
              peerEdge: msg.peerEdge === 'right' ? 'right' : 'left',
            };
            if (msg.owners) owners = { ...msg.owners };
            if (onSyncDuoMode && owners.fairy && owners.youkai && owners.fairy !== owners.youkai) {
              try { onSyncDuoMode(true); } catch {}
            }
            if (msg.hostState) hostStateSnapshot = msg.hostState;
            if (Array.isArray(msg.vaultItems)) {
              vaultItems = msg.vaultItems;
              scheduleSatPrecache(vaultItems);
            }
            ws.sendJson({ type: 'ping-rtt', ts: Date.now() });
            if (msg.codeManifest) {
              handlePeerManifest({ manifest: msg.codeManifest, isReply: true }, ws);
            } else {
              pushState();
            }
            return;
          }
          if (handleCodeSyncWsMessage(msg, ws)) return;
          if (msg.type === 'vault-sync' && Array.isArray(msg.items)) {
            vaultItems = msg.items;
            scheduleSatPrecache(vaultItems);
            pushState();
            return;
          }
          if (msg.type === 'vault-new' && msg.item) {
            const existsIdx = vaultItems.findIndex((it) => it.id === msg.item.id);
            if (existsIdx < 0) vaultItems.unshift(msg.item);
            scheduleSatPrecache([msg.item]);
            if (msg.item.fromDeviceId && msg.item.fromDeviceId !== readCfg().deviceId) {
              const kind = msg.item.kind || 'file';
              const noun = kind === 'link'
                ? (msg.item.mediaType === 'video' ? 'liên kết video' : 'liên kết')
                : kind === 'text'
                  ? 'ghi chú'
                  : kind === 'image'
                    ? 'hình ảnh'
                    : kind === 'video'
                      ? 'video'
                      : 'tệp';
              const sizePart = (kind === 'link' || kind === 'text') ? '' : ` (${formatVaultBytes(msg.item.size)})`;
              const chip = kind === 'link'
                ? (msg.item.mediaType === 'video' ? '🎬 VIDEO MỚI' : '🔗 LINK MỚI')
                : kind === 'text'
                  ? '📝 GHI CHÚ MỚI'
                  : kind === 'image'
                    ? '🖼 ẢNH MỚI'
                    : kind === 'video'
                      ? '🎬 VIDEO MỚI'
                      : '📦 TỆP MỚI';
              emitButlerEvent({
                kind: 'peer-vault-new',
                mood: 'smug',
                item: msg.item,
                quip: `— Ting~ ${msg.item.fromDeviceName || 'PC'} vừa đưa ${noun} ${msg.item.name}${sizePart} vào Kho Dữ Liệu H.D.D.`,
                chip,
              });
            }
            pushState();
            return;
          }
          if (msg.type === 'pong-rtt' && Number(msg.ts) > 0) {
            latencyMs = Math.max(1, Date.now() - Number(msg.ts));
            pushState();
            return;
          }
          if (msg.type === 'owners-sync' && msg.owners) {
            owners = { ...msg.owners };
            if (msg.duoMode === true && onSyncDuoMode) {
              try { onSyncDuoMode(true); } catch {}
            }
            pushState();
            return;
          }
          if (msg.type === 'host-state' && msg.state) {
            hostStateSnapshot = msg.state;
            pushState();
            return;
          }
          if (msg.type === 'portal-arrive') {
            if (msg.owners) owners = { ...msg.owners };
            if (msg.duoMode === true && onSyncDuoMode) {
              try { onSyncDuoMode(true); } catch {}
            }
            const arrivePersona = msg.persona || 'both';
            emitButlerEvent({
              kind: 'peer-portal-arrive',
              mood: 'smug',
              persona: arrivePersona,
              entryEdge: msg.entryEdge || cfg.peerEdge,
              yRatio: Number(msg.yRatio) || 0.5,
              fromDeviceName: msg.fromDeviceName || hubInfo.deviceName || 'PC',
              quip: arrivePersona === 'youkai'
                ? 'Hừm~ Youkai đã tiếp quản màn hình này rồi nhé, Master.'
                : `— Ting~ Đã dịch chuyển từ ${msg.fromDeviceName || 'PC'} sang đây, thưa Master.`,
            });
            pushState();
            return;
          }
          if (msg.type === 'portal-depart') {
            if (msg.owners) owners = { ...msg.owners };
            emitButlerEvent({
              kind: 'peer-portal-depart',
              mood: 'idle',
              persona: msg.persona || 'both',
              exitEdge: msg.exitEdge || cfg.peerEdge,
              yRatio: Number(msg.yRatio) || 0.5,
              dashDurationMs: Number(msg.dashDurationMs) || 0,
              toDeviceName: msg.toDeviceName || hubInfo.deviceName || 'PC',
              quip: `— Đã bước qua Cổng Hollow về ${msg.toDeviceName || 'PC'}.`,
            });
            if (msg.owners) pushState();
            return;
          }
          if (msg.type === 'portal-summon-pending') {
            emitButlerEvent({
              kind: 'peer-summon-pending',
              mood: 'idle',
              persona: msg.persona || 'both',
              entryEdge: msg.entryEdge || cfg.peerEdge,
              yRatio: Number(msg.yRatio) || 0.5,
              dashDurationMs: Number(msg.dashDurationMs) || 0,
              fromDeviceName: msg.fromDeviceName || hubInfo.deviceName || 'PC',
            });
            return;
          }
          if (msg.type === 'remote-speak' && msg.wavPath) {
            downloadRemoteVoice(msg.wavPath, msg);
          }
        },
        onClose: () => {
          const wasConn = lastConnected;
          const cfgNow = readCfg();
          const ownedAnyBeforeClose = Boolean(
            cfgNow.deviceId && (owners.fairy === cfgNow.deviceId || owners.youkai === cfgNow.deviceId),
          );
          lastConnected = false;
          if (clientWs === ws) clientWs = null;
          clearClientTimers();
          if (wasConn && satelliteHandshaked && !ownedAnyBeforeClose) {
            startSatelliteGrace();
          }
          if (wasConn) pushState();
          scheduleClientReconnect();
        },
      });

      clientWs = ws;
      ws.sendJson({
        type: 'hello',
        deviceId: cfg.deviceId,
        deviceName: cfg.deviceName,
        platform: process.platform,
        ip: myIp,
        peerEdge: cfg.peerEdge,
        codeManifest: refreshLocalCodeManifest(),
      });

      clearClientTimers();
      clientPingTimer = setInterval(() => {
        if (ws.isOpen()) {
          ws.ping('hdd');
          ws.sendJson({ type: 'ping-rtt', ts: Date.now() });
        }
      }, 15_000);
      if (typeof clientPingTimer.unref === 'function') clientPingTimer.unref();
    });

    req.on('response', (res) => {
      bindError = res.statusCode === 401 ? 'Sai mã ghép đôi 6 ký tự (401).' : `HTTP ${res.statusCode}`;
      res.resume();
      lastConnected = false;
      pushState();
      scheduleClientReconnect();
    });

    req.on('timeout', () => {
      bindError = 'Quá thời gian kết nối Hub';
      try { req.destroy(); } catch {}
    });

    req.on('error', (err) => {
      bindError = err?.message || 'Không kết nối được Hub';
      lastConnected = false;
      pushState();
      scheduleClientReconnect();
    });

    req.end();
  }

  function start() {
    if (started) return;
    started = true;
    const cfg = readCfg();
    ensureDefaultOwners();
    if (!cfg.enabled) {
      clearSatelliteStandbyTimers();
      satelliteGraceActive = false;
      satelliteHandshaked = true;
      stopCodeWatcher();
      return;
    }
    startCodeWatcher();
    if (cfg.role === 'hub') {
      clearSatelliteStandbyTimers();
      satelliteGraceActive = false;
      satelliteHandshaked = true;
      startHubServer();
    } else {
      if (isSatelliteConfigured(cfg)) armSatelliteHandshake();
      else satelliteHandshaked = true;
      connectSatelliteClient();
    }
  }

  function stop() {
    started = false;
    stopCodeWatcher();
    clearTimeout(hostRetryTimer);
    hostRetryTimer = null;
    clearTimeout(pendingRecallTimer);
    pendingRecallTimer = null;
    clearClientTimers();
    clearSatelliteStandbyTimers();
    satelliteGraceActive = false;
    satelliteHandshaked = !isSatelliteConfigured();
    for (const t of disconnectTimers.values()) clearTimeout(t);
    disconnectTimers.clear();
    for (const p of peers.values()) {
      try { p.ws.close(); } catch {}
    }
    peers.clear();
    if (clientWs) {
      try { clientWs.close(); } catch {}
      clientWs = null;
    }
    lastConnected = false;
    if (httpServer) {
      try { httpServer.close(); } catch {}
      httpServer = null;
    }
    actualBindHost = '';
    hubVaultLoaded = false;
    activeTransfer = null;
    lastTransferPct = -1;
    satPrecacheQueue.length = 0;
    satPrecacheRunning = false;
    vaultItems = [];
    vaultPathMap.clear();
  }

  function reconfigure() {
    stop();
    start();
    pushState();
  }

  function requestPortalJump({ persona = 'both', fromEdge, yRatio = 0.5 } = {}) {
    const cfg = readCfg();
    if (!isConnected()) return { ok: false, error: 'not_connected' };
    if (cfg.role === 'hub') {
      const peer = getActivePeer();
      return applyHubPortalJump({
        persona,
        fromEdge: fromEdge || cfg.peerEdge,
        yRatio,
        sourceDeviceId: cfg.deviceId,
        targetDeviceId: peer?.deviceId,
      });
    }
    clientWs.sendJson({
      type: 'portal-jump',
      persona,
      fromEdge: fromEdge || cfg.peerEdge,
      yRatio,
      sourceDeviceId: cfg.deviceId,
      targetDeviceId: hubInfo.deviceId,
    });
    return { ok: true, queued: true };
  }

  function requestRecall({ persona = 'both', yRatio = 0.5 } = {}) {
    const cfg = readCfg();
    if (!isConnected()) return { ok: false, error: 'not_connected' };
    if (cfg.role === 'hub') {
      return applyHubRecall({ persona, targetDeviceId: cfg.deviceId, yRatio });
    }
    clientWs.sendJson({ type: 'recall', persona, targetDeviceId: cfg.deviceId, yRatio });
    return { ok: true, queued: true };
  }

  function requestSplitDuo() {
    const cfg = readCfg();
    if (!isConnected()) return { ok: false, error: 'not_connected' };
    if (cfg.role === 'hub') {
      return applyHubSplitDuo({ primaryDeviceId: cfg.deviceId });
    }
    clientWs.sendJson({ type: 'split-duo', primaryDeviceId: cfg.deviceId });
    return { ok: true, queued: true };
  }

  function broadcastHostState(snap) {
    const cfg = readCfg();
    if (cfg.role !== 'hub' || !snap) return;
    const slim = {
      mood: String(snap.mood || 'idle'),
      emotionMood: String(snap.emotionMood || 'idle'),
      dialogueQuip: String(snap.dialogueQuip || '').slice(0, 220),
      voiceActive: Boolean(snap.voiceActive),
      conversationId: String(snap.conversationId || ''),
      modelName: String(snap.modelName || ''),
      updatedAt: Number(snap.updatedAt) || 0,
    };
    const sig = `${slim.mood}|${slim.emotionMood}|${slim.dialogueQuip}|${slim.voiceActive ? 1 : 0}`;
    hostStateSnapshot = slim;
    if (sig === lastBroadcastSig) return;
    lastBroadcastSig = sig;
    broadcastToPeers({ type: 'host-state', state: slim });
  }

  function sendRemoteSpeakChunk(payload) {
    const cfg = readCfg();
    if (cfg.role !== 'hub' || !payload) return false;
    const p = payload.persona === 'youkai' ? 'youkai' : 'fairy';
    const ownerId = owners[p];
    if (!ownerId || ownerId === cfg.deviceId) return false;
    const peer = peers.get(ownerId);
    if (!peer || !peer.ws || !peer.ws.isOpen()) return false;
    const rawUrl = String(payload.url || '').split('?')[0];
    const fileName = rawUrl.split('/').pop();
    if (!fileName || !/^[A-Za-z0-9_-]+\.wav$/i.test(fileName)) return false;
    return peer.ws.sendJson({
      type: 'remote-speak',
      persona: p,
      wavPath: `/api/peer/voice/${fileName}`,
      reqId: Number(payload.reqId) || 0,
      text: String(payload.text || ''),
      chunkIndex: Number(payload.chunkIndex) || 0,
      totalChunks: Number(payload.totalChunks) || 1,
      replaceQueue: Boolean(payload.replaceQueue),
    });
  }

  function httpJsonOrBinary(method, path, bodyObj = null, timeoutMs = 18_000) {
    return new Promise((resolve) => {
      const cfg = readCfg();
      if (!cfg.hubHost || !cfg.pairToken) {
        resolve({ status: 0, error: 'missing_hub_config' });
        return;
      }
      const bodyStr = bodyObj ? JSON.stringify(bodyObj) : '';
      const headers = { 'X-HDD-Token': cfg.pairToken };
      if (bodyObj) {
        headers['Content-Type'] = 'application/json; charset=utf-8';
        headers['Content-Length'] = Buffer.byteLength(bodyStr, 'utf8');
      }
      const req = http.request({
        host: cfg.hubHost,
        port: cfg.port,
        path,
        method,
        headers,
        timeout: timeoutMs,
      }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            buffer: buf,
          });
        });
      });
      req.on('timeout', () => {
        try { req.destroy(); } catch {}
        resolve({ status: 0, error: 'timeout' });
      });
      req.on('error', (err) => resolve({ status: 0, error: err?.message || 'network_error' }));
      if (bodyStr) req.write(bodyStr);
      req.end();
    });
  }

  async function requestRemoteTts({ text, persona = 'fairy', maxChars = 240, maxClauses = 2 } = {}) {
    if (!shouldUseRemoteTts() || !voiceDir) return { ok: false, error: 'remote_tts_disabled' };
    const t0 = Date.now();
    const res = await httpJsonOrBinary('POST', '/api/peer/tts', { text, persona, maxChars, maxClauses }, 35_000);
    if (res.status !== 200 || !res.buffer || res.buffer.length < 44) {
      return { ok: false, error: res.error || `http_${res.status}` };
    }
    try {
      mkdirSync(voiceDir, { recursive: true });
      peerAudioSeq = (peerAudioSeq + 1) % 16;
      const localName = `peer-tts-${peerAudioSeq}.wav`;
      writeFileSync(join(voiceDir, localName), res.buffer);
      return {
        ok: true,
        url: `/assets/voice/${localName}?t=${Date.now()}`,
        text: String(text || ''),
        persona: persona === 'youkai' ? 'youkai' : 'fairy',
        seedvc: res.headers?.['x-hdd-seedvc'] === '1',
        elapsedMs: Date.now() - t0,
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'write_failed' };
    }
  }

  async function forwardDropToHub(payload = {}) {
    if (!shouldForwardDropToHub()) return { ok: false, error: 'remote_drop_disabled' };
    const outgoing = {
      vaultItemId: String(payload.vaultItemId || ''),
      text: String(payload.text || ''),
      url: String(payload.url || ''),
      videoUrl: String(payload.videoUrl || ''),
      imageUrl: String(payload.imageUrl || ''),
      imageDataUrl: String(payload.imageDataUrl || ''),
      persona: payload.persona === 'youkai' ? 'youkai' : 'fairy',
      fromClipboard: Boolean(payload.fromClipboard),
      autoSend: payload.autoSend,
      target: payload.target || 'chat',
      fileName: '',
      fileBase64: '',
    };
    const paths = Array.isArray(payload.paths) ? payload.paths : [];
    if (!outgoing.vaultItemId && paths.length > 0 && existsSync(paths[0])) {
      try {
        const st = statSync(paths[0]);
        if (st.size > 0 && st.size <= 10 * 1024 * 1024) {
          outgoing.fileName = basename(paths[0]);
          outgoing.fileBase64 = readFileSync(paths[0]).toString('base64');
        }
      } catch {}
    }
    const res = await httpJsonOrBinary('POST', '/api/peer/drop', outgoing, 15_000);
    if (res.status !== 200) {
      return { ok: false, error: res.error || `http_${res.status}` };
    }
    try {
      return JSON.parse(res.buffer.toString('utf8'));
    } catch {
      return { ok: true };
    }
  }

  async function pingPeer() {
    const cfg = readCfg();
    if (cfg.role === 'hub') {
      const peer = getActivePeer();
      if (!peer || !peer.ws.isOpen()) return { ok: false, connected: false, error: 'no_peer' };
      peer.ws.sendJson({ type: 'ping-rtt', ts: Date.now() });
      return { ok: true, connected: true, peerName: peer.deviceName, peerIp: peer.ip, tailscaleIp: actualBindHost };
    }
    const t0 = Date.now();
    const res = await httpJsonOrBinary('GET', '/api/peer/ping', null, 5000);
    if (res.status === 200) {
      latencyMs = Math.max(1, Date.now() - t0);
      pushState();
      try {
        return { ok: true, latencyMs, ...JSON.parse(res.buffer.toString('utf8')) };
      } catch {
        return { ok: true, latencyMs };
      }
    }
    return { ok: false, error: res.error || `http_${res.status}` };
  }

  async function shareLocalFileToVault(filePath, opts = {}) {
    const srcPath = String(filePath || '').trim();
    if (!srcPath || !existsSync(srcPath)) {
      return { ok: false, error: 'file_not_found' };
    }
    let st;
    try {
      st = statSync(srcPath);
    } catch (err) {
      return { ok: false, error: err?.message || 'stat_failed' };
    }
    if (!st.isFile()) {
      return { ok: false, error: 'not_a_file' };
    }
    const cfg = readCfg();
    const copyToManaged = Boolean(opts?.copyToManaged);
    const safeName = sanitizeVaultFileName(opts?.displayName || basename(srcPath));
    const kind = opts?.kind || inferFileVaultKind(safeName);
    if (cfg.role === 'hub') {
      let targetPath = srcPath;
      let isManagedCopy = false;
      if (copyToManaged) {
        const destPath = pickUniqueDestPath(vaultDir, safeName);
        try {
          copyFileSync(srcPath, destPath);
          targetPath = destPath;
          isManagedCopy = true;
        } catch (err) {
          return { ok: false, error: err?.message || 'copy_failed' };
        }
      }
      const item = registerHubVaultFile({
        localPath: targetPath,
        name: safeName,
        size: st.size,
        fromDeviceId: cfg.deviceId,
        fromDeviceName: cfg.deviceName,
        isManagedCopy,
        kind,
      });
      return { ok: true, item, zeroCopy: !isManagedCopy };
    }
    if (!cfg.hubHost || !cfg.pairToken) {
      return { ok: false, error: 'missing_hub_config' };
    }
    const uploadId = `u-${randomBytes(4).toString('hex')}`;
    const q = new URLSearchParams({
      name: safeName,
      fromId: cfg.deviceId,
      from: cfg.deviceName,
      size: String(st.size),
    });
    return new Promise((resolvePromise) => {
      let settled = false;
      const done = (out) => {
        if (settled) return;
        settled = true;
        updateTransferProgress(null);
        resolvePromise(out);
      };
      const req = http.request({
        host: cfg.hubHost,
        port: cfg.port,
        path: `/api/peer/vault/upload?${q.toString()}`,
        method: 'POST',
        headers: {
          'X-HDD-Token': cfg.pairToken,
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(st.size),
          'X-HDD-Size': String(st.size),
        },
        timeout: 0,
      }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed = null;
          try { parsed = raw ? JSON.parse(raw) : null; } catch {}
          if (res.statusCode >= 200 && res.statusCode < 300 && parsed?.item) {
            if (!vaultItems.some((it) => it.id === parsed.item.id)) {
              vaultItems.unshift(parsed.item);
            }
            pushState();
            done({ ok: true, item: parsed.item });
          } else {
            done({ ok: false, error: parsed?.error || `http_${res.statusCode || 0}` });
          }
        });
      });
      req.setTimeout(0);
      req.on('error', (err) => done({ ok: false, error: err?.message || 'upload_error' }));

      let bytesSent = 0;
      updateTransferProgress({
        id: uploadId,
        name: safeName,
        direction: 'upload',
        bytesDone: 0,
        bytesTotal: st.size,
      }, true);

      const rs = createReadStream(srcPath);
      rs.on('data', (chunk) => {
        bytesSent += chunk.length;
        updateTransferProgress({
          id: uploadId,
          name: safeName,
          direction: 'upload',
          bytesDone: bytesSent,
          bytesTotal: st.size,
        });
      });
      rs.on('error', (err) => {
        try { req.destroy(); } catch {}
        done({ ok: false, error: err?.message || 'read_error' });
      });
      rs.pipe(req);
    });
  }

  async function downloadVaultItem(id, customDestDir = '') {
    const targetId = String(id || '').trim();
    const cfg = readCfg();
    const targetDir = String(customDestDir || downloadsDir).trim() || downloadsDir;
    if (cfg.role === 'hub') ensureHubVaultLoaded();
    const foundItem = vaultItems.find((it) => it.id === targetId) || null;

    if (cfg.role === 'hub') {
      const srcPath = vaultPathMap.get(targetId);
      if (!foundItem || !srcPath || !existsSync(srcPath)) {
        return { ok: false, error: 'vault_item_not_found' };
      }
      if (!foundItem.isManagedCopy && !customDestDir) {
        return { ok: true, filePath: srcPath, item: foundItem, alreadyLocal: true };
      }
      let st;
      try {
        st = statSync(srcPath);
      } catch (err) {
        return { ok: false, error: err?.message || 'stat_failed' };
      }
      const destPath = pickUniqueDestPath(targetDir, foundItem.name);
      const partPath = `${destPath}.part`;
      return new Promise((resolvePromise) => {
        let settled = false;
        const done = (out) => {
          if (settled) return;
          settled = true;
          updateTransferProgress(null);
          resolvePromise(out);
        };
        let bytesCopied = 0;
        updateTransferProgress({
          id: targetId,
          name: foundItem.name,
          direction: 'download',
          bytesDone: 0,
          bytesTotal: st.size,
        }, true);
        const rs = createReadStream(srcPath);
        const ws = createWriteStream(partPath);
        const abortCopy = (errMsg) => {
          try { rs.destroy(); } catch {}
          try { ws.destroy(); } catch {}
          try { if (existsSync(partPath)) unlinkSync(partPath); } catch {}
          done({ ok: false, error: errMsg });
        };
        rs.on('data', (c) => {
          bytesCopied += c.length;
          updateTransferProgress({
            id: targetId,
            name: foundItem.name,
            direction: 'download',
            bytesDone: bytesCopied,
            bytesTotal: st.size,
          });
        });
        rs.on('error', (err) => abortCopy(err?.message || 'read_error'));
        ws.on('error', (err) => abortCopy(err?.message || 'write_error'));
        ws.on('finish', () => {
          if (settled) return;
          try {
            renameSync(partPath, destPath);
          } catch (err) {
            abortCopy(err?.message || 'rename_failed');
            return;
          }
          emitButlerEvent({
            kind: 'peer-vault-downloaded',
            mood: 'done',
            item: foundItem,
            filePath: destPath,
            quip: `— Ting~ Đã lưu ${foundItem.name} (${formatVaultBytes(bytesCopied)}) vào ${basename(targetDir)}.`,
            chip: '✅ ĐÃ TẢI',
          });
          done({ ok: true, filePath: destPath, item: foundItem });
        });
        rs.pipe(ws);
      });
    }

    if (!cfg.hubHost || !cfg.pairToken) {
      return { ok: false, error: 'missing_hub_config' };
    }
    const displayName = foundItem?.name || `${targetId || 'vault-file'}.bin`;
    const destPath = pickUniqueDestPath(targetDir, displayName);
    const dlRes = await downloadFromHubStream({
      host: cfg.hubHost,
      port: cfg.port,
      token: cfg.pairToken,
      targetId,
      destPath,
      displayName,
      expectedSize: foundItem?.size || 0,
      silent: false,
    });
    if (!dlRes?.ok) {
      return { ok: false, error: dlRes?.error || 'download_failed' };
    }
    const finalItem = foundItem || { id: targetId, name: displayName, size: dlRes.bytesDone || 0 };
    emitButlerEvent({
      kind: 'peer-vault-downloaded',
      mood: 'done',
      item: finalItem,
      filePath: dlRes.filePath,
      quip: `— Ting~ Đã tải ${finalItem.name} (${formatVaultBytes(dlRes.bytesDone || 0)}) về ${basename(targetDir)}.`,
      chip: '✅ ĐÃ TẢI',
    });
    return { ok: true, filePath: dlRes.filePath, item: finalItem };
  }

  async function prepareVaultDragFile(id) {
    const cfg = readCfg();
    const targetId = String(id || '').trim();
    if (!targetId) return { ok: false, error: 'missing_id' };
    if (cfg.role === 'hub') {
      ensureHubVaultLoaded();
      const item = vaultItems.find((it) => it.id === targetId) || null;
      if (!item) return { ok: false, error: 'vault_item_not_found' };
      if (item.kind === 'link' || item.kind === 'text') return { ok: true, item, isData: true, cached: true };
      const localPath = vaultPathMap.get(targetId) || '';
      if (!localPath || !existsSync(localPath)) return { ok: false, error: 'vault_file_missing' };
      return { ok: true, filePath: localPath, item, cached: true };
    }
    let item = vaultItems.find((it) => it.id === targetId) || null;
    if (!item) {
      await refreshVaultList();
      item = vaultItems.find((it) => it.id === targetId) || null;
    }
    if (!item) return { ok: false, error: 'vault_item_not_found' };
    if (item.kind === 'link' || item.kind === 'text') {
      return { ok: true, item, isData: true, cached: true };
    }
    return ensureSatDragCached(item, { silent: false });
  }

  async function removeVaultItem(id) {
    const cfg = readCfg();
    const targetId = String(id || '').trim();
    if (!targetId) return { ok: false, error: 'missing_id' };
    if (cfg.role === 'hub') return deleteHubVaultItem(targetId);
    const res = await httpJsonOrBinary('DELETE', `/api/peer/vault/${encodeURIComponent(targetId)}`, null, 12_000);
    if (res.status >= 200 && res.status < 300) {
      vaultItems = vaultItems.filter((it) => it.id !== targetId);
      removeSatDragCacheItem(targetId);
      pushState();
      try {
        return JSON.parse(res.buffer.toString('utf8'));
      } catch {
        return { ok: true, removedId: targetId };
      }
    }
    return { ok: false, error: res.error || `http_${res.status}` };
  }

  async function saveDataToVault(payload = {}) {
    const cfg = readCfg();
    if (cfg.role === 'hub') {
      try {
        const item = await ingestHubVaultItemPayload(payload, {
          fromDeviceId: cfg.deviceId,
          fromDeviceName: cfg.deviceName,
        });
        if (!item) return { ok: false, error: 'empty_vault_data' };
        return { ok: true, item };
      } catch (err) {
        return { ok: false, error: err?.message || 'save_failed' };
      }
    }
    const res = await httpJsonOrBinary(
      'POST',
      '/api/peer/vault/item',
      {
        ...payload,
        fromDeviceId: cfg.deviceId,
        fromDeviceName: cfg.deviceName,
      },
      25_000,
    );
    if (res.status >= 200 && res.status < 300) {
      try {
        const parsed = JSON.parse(res.buffer.toString('utf8'));
        if (parsed?.ok && parsed.item) {
          if (!vaultItems.some((it) => it.id === parsed.item.id)) {
            vaultItems.unshift(parsed.item);
          }
          pushState();
          return { ok: true, item: parsed.item };
        }
      } catch {}
    }
    return { ok: false, error: res.error || `http_${res.status}` };
  }

  function getVaultItemForChat(id) {
    const cfg = readCfg();
    const targetId = String(id || '').trim();
    if (!targetId) return null;
    if (cfg.role === 'hub') ensureHubVaultLoaded();
    const item = vaultItems.find((it) => it.id === targetId) || null;
    if (!item) return null;
    const localPath = cfg.role === 'hub' ? (vaultPathMap.get(targetId) || '') : '';
    return { item: { ...item }, localPath };
  }

  async function refreshVaultList() {
    const cfg = readCfg();
    if (cfg.role === 'hub') {
      const items = publicVaultList();
      pushState();
      return { ok: true, items };
    }
    const res = await httpJsonOrBinary('GET', '/api/peer/vault/list', null, 10_000);
    if (res.status === 200) {
      try {
        const parsed = JSON.parse(res.buffer.toString('utf8'));
        if (Array.isArray(parsed?.items)) {
          vaultItems = parsed.items;
          scheduleSatPrecache(vaultItems);
          pushState();
        }
        return { ok: true, items: vaultItems };
      } catch {}
    }
    return { ok: false, error: res.error || `http_${res.status}` };
  }

  async function refreshDiscoveredPeers() {
    discoveredPeers = await discoverTailscalePeers();
    pushState();
    return discoveredPeers;
  }

  async function requestCodeSync({ mode = 'auto' } = {}) {
    const cfg = readCfg();
    if (!repoRoot) return { ok: false, error: 'repo_root_unconfigured' };
    if (!isConnected()) return { ok: false, error: 'not_connected' };
    const localM = refreshLocalCodeManifest();
    const targetWs = cfg.role === 'hub' ? getActivePeer()?.ws : clientWs;
    if (!targetWs || !targetWs.isOpen()) return { ok: false, error: 'not_connected' };

    const cleanMode = mode === 'push' || mode === 'pull' ? mode : 'auto';
    if (cleanMode === 'pull') {
      targetWs.sendJson({ type: 'code-sync-request', all: true, manualForce: true });
      return { ok: true, mode: 'pull', localRevision: localM?.revisionHash || '' };
    }
    if (cleanMode === 'push') {
      const payloads = await collectValidatedPayloads((localM?.files || []).map((f) => f.relPath));
      if (!payloads.length) return { ok: false, error: 'no_valid_files' };
      const count = sendCodeBundle(targetWs, payloads, { reason: 'manual-push', manualForce: true });
      lastCodeSync = {
        at: Date.now(),
        direction: 'out',
        fromDeviceName: cfg.deviceName,
        files: payloads.map((p) => p.relPath),
        revisionHash: localM?.revisionHash || '',
        ok: true,
        error: '',
        needsNativeRebuild: false,
      };
      pushState();
      return { ok: true, mode: 'push', sentCount: count, localRevision: localM?.revisionHash || '' };
    }
    targetWs.sendJson({
      type: 'code-manifest',
      isReply: false,
      manifest: localM,
      manualForce: true,
    });
    return { ok: true, mode: 'auto', localRevision: localM?.revisionHash || '' };
  }

  function localVaultSnapshotList() {
    const cfg = readCfg();
    const list = publicVaultList();
    return list.map((it) => {
      if (it.kind === 'link' || it.kind === 'text') {
        return { ...it, dragReady: true, localDragPath: '' };
      }
      if (cfg.role === 'hub') {
        const p = vaultPathMap.get(it.id) || '';
        const ready = Boolean(p && existsSync(p));
        return { ...it, dragReady: ready, localDragPath: ready ? p : '' };
      }
      const p = resolveSatDragCachePath(it);
      return { ...it, dragReady: Boolean(p), localDragPath: p || '' };
    });
  }

  function getStatusSnapshot() {
    const cfg = readCfg();
    ensureDefaultOwners();
    const activePeer = getActivePeer();
    const connected = isConnected();
    const localFairy = isPersonaLocal('fairy');
    const localYoukai = isPersonaLocal('youkai');
    const localAny = localFairy || localYoukai;
    const satConfigured = isSatelliteConfigured(cfg);
    const satHandshaked = satConfigured ? satelliteHandshaked : true;
    const standbyPortalOnly = !localAny && (
      connected ||
      (satConfigured && (!satHandshaked || satelliteGraceActive))
    );
    const currentVault = localVaultSnapshotList();
    if (repoRoot && !localCodeManifest) refreshLocalCodeManifest();
    const localRev = localCodeManifest?.revisionHash || '';
    const peerRev = connected ? peerCodeRevision : '';
    return {
      enabled: cfg.enabled,
      role: cfg.role,
      deviceId: cfg.deviceId,
      deviceName: cfg.deviceName,
      tailscaleIp: cfg.role === 'hub' ? (actualBindHost || detectTailscaleIp()) : detectTailscaleIp(),
      bindHost: actualBindHost,
      bindError,
      hubHost: cfg.hubHost,
      port: cfg.port,
      pairToken: cfg.pairToken,
      peerEdge: cfg.peerEdge,
      remoteTts: cfg.remoteTts,
      remoteDrop: cfg.remoteDrop,
      autoUpdate: cfg.autoUpdate,
      connected,
      peerName: cfg.role === 'hub' ? (activePeer?.deviceName || '') : (connected ? (hubInfo.deviceName || cfg.hubHost) : ''),
      peerIp: cfg.role === 'hub' ? (activePeer?.ip || '') : (connected ? cfg.hubHost : ''),
      peerOs: cfg.role === 'hub' ? (activePeer?.platform || '') : (connected ? 'windows' : ''),
      latencyMs,
      owners: { ...owners },
      localPersonas: { fairy: localFairy, youkai: localYoukai },
      remoteHasAny: connected && (!localFairy || !localYoukai),
      satelliteHandshaked: satHandshaked,
      standbyPortalOnly,
      hostState: cfg.role === 'satellite' ? hostStateSnapshot : null,
      discoveredPeers,
      vaultItems: currentVault,
      vaultCount: currentVault.length,
      activeTransfer: activeTransfer ? { ...activeTransfer } : null,
      downloadsDir,
      codeSync: {
        enabled: Boolean(repoRoot && cfg.autoUpdate),
        localRevision: localRev,
        peerRevision: peerRev,
        fileCount: localCodeManifest?.fileCount || 0,
        peerFileCount: connected ? peerCodeFileCount : 0,
        inSync: Boolean(connected && localRev && peerRev && localRev === peerRev),
        lastSyncAt: lastCodeSync?.at || 0,
        lastDirection: lastCodeSync?.direction || '',
        lastFiles: Array.isArray(lastCodeSync?.files) ? lastCodeSync.files : [],
        lastError: lastCodeSync?.error || '',
        needsNativeRebuild: Boolean(lastCodeSync?.needsNativeRebuild),
      },
    };
  }

  return {
    start,
    stop,
    reconfigure,
    isConnected,
    isPersonaLocal,
    hasLocalAny,
    shouldUseRemoteTts,
    shouldForwardDropToHub,
    requestPortalJump,
    requestRecall,
    requestSplitDuo,
    requestCodeSync,
    broadcastHostState,
    sendRemoteSpeakChunk,
    requestRemoteTts,
    forwardDropToHub,
    shareLocalFileToVault,
    saveDataToVault,
    getVaultItemForChat,
    prepareVaultDragFile,
    downloadVaultItem,
    removeVaultItem,
    refreshVaultList,
    pingPeer,
    refreshDiscoveredPeers,
    getStatusSnapshot,
    updateConfig: (patch) => {
      onUpdateConfig(patch);
      reconfigure();
      return getStatusSnapshot();
    },
  };
}

function extractWavPcmData(wavBuf) {
  if (!Buffer.isBuffer(wavBuf) || wavBuf.length < 44) return null;
  if (wavBuf.toString('ascii', 0, 4) !== 'RIFF' || wavBuf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let offset = 12;
  let fmt = null;
  let data = null;
  while (offset + 8 <= wavBuf.length) {
    const id = wavBuf.toString('ascii', offset, offset + 4);
    const size = wavBuf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(wavBuf.length, bodyStart + size);
    if (id === 'fmt ') fmt = wavBuf.subarray(bodyStart, bodyEnd);
    else if (id === 'data') {
      data = wavBuf.subarray(bodyStart, bodyEnd);
      break;
    }
    offset = bodyStart + size + (size & 1);
  }
  if (!fmt || !data) return null;
  return { fmt, data };
}

function concatWavBuffers(filePaths) {
  const valid = (Array.isArray(filePaths) ? filePaths : []).filter((p) => p && existsSync(p));
  if (!valid.length) return null;
  if (valid.length === 1) {
    try { return readFileSync(valid[0]); } catch { return null; }
  }
  const parts = [];
  let baseFmt = null;
  for (const p of valid) {
    try {
      const parsed = extractWavPcmData(readFileSync(p));
      if (!parsed) continue;
      if (!baseFmt) baseFmt = parsed.fmt;
      else if (Buffer.compare(baseFmt, parsed.fmt) !== 0) continue;
      parts.push(parsed.data);
    } catch {}
  }
  if (!baseFmt || !parts.length) {
    try { return readFileSync(valid[0]); } catch { return null; }
  }
  const pcm = Buffer.concat(parts);
  const hdr = Buffer.allocUnsafe(20 + baseFmt.length);
  hdr.write('RIFF', 0, 4, 'ascii');
  hdr.writeUInt32LE(12 + baseFmt.length + 8 + pcm.length, 4);
  hdr.write('WAVE', 8, 4, 'ascii');
  hdr.write('fmt ', 12, 4, 'ascii');
  hdr.writeUInt32LE(baseFmt.length, 16);
  baseFmt.copy(hdr, 20);
  const dataHdr = Buffer.allocUnsafe(8);
  dataHdr.write('data', 0, 4, 'ascii');
  dataHdr.writeUInt32LE(pcm.length, 4);
  return Buffer.concat([hdr, dataHdr, pcm]);
}

function computePeerStatusSig(ps) {
  if (!ps) return '';
  const lp = ps.localPersonas || {};
  const hs = ps.hostState ? `${ps.hostState.mood}|${ps.hostState.voiceActive ? 1 : 0}|${ps.hostState.dialogueQuip}` : '';
  const vaultSig = Array.isArray(ps.vaultItems)
    ? ps.vaultItems.map((v) => `${v.id}:${v.kind || ''}:${v.dragReady ? 1 : 0}`).join(',')
    : '';
  const xferSig = ps.activeTransfer
    ? `${ps.activeTransfer.id}:${ps.activeTransfer.direction}:${ps.activeTransfer.percent}`
    : '';
  return [
    ps.enabled ? 1 : 0,
    ps.role || '',
    ps.connected ? 1 : 0,
    ps.tailscaleIp || '',
    ps.hubHost || '',
    ps.port || 17432,
    ps.pairToken || '',
    ps.peerEdge || 'left',
    ps.remoteTts ? 1 : 0,
    ps.remoteDrop ? 1 : 0,
    ps.autoUpdate !== false ? 1 : 0,
    ps.peerName || '',
    ps.latencyMs || 0,
    ps.bindError || '',
    lp.fairy ? 1 : 0,
    lp.youkai ? 1 : 0,
    ps.satelliteHandshaked !== false ? 1 : 0,
    ps.standbyPortalOnly ? 1 : 0,
    ps.codeSync?.localRevision || '',
    ps.codeSync?.peerRevision || '',
    ps.codeSync?.lastSyncAt || 0,
    ps.codeSync?.needsNativeRebuild ? 1 : 0,
    ps.discoveredPeers?.length || 0,
    hs,
    vaultSig,
    xferSig,
  ].join(':');
}

function decodeBasicHtmlAttr(val) {
  return String(val || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

function extractClipboardPayloadMedia(html = '', rawText = '') {
  const htmlStr = String(html || '');
  const txt = String(rawText || '').trim();
  let videoUrl = '';
  let imageUrl = '';
  let imageDataUrl = '';
  let linkUrl = '';
  let title = '';

  if (htmlStr) {
    const vidMatch = htmlStr.match(/<(?:video|source)\b[^>]*\bsrc=["']([^"']+)["']/i);
    if (vidMatch && /^https?:\/\//i.test(decodeBasicHtmlAttr(vidMatch[1]))) {
      videoUrl = decodeBasicHtmlAttr(vidMatch[1]);
    }
    const imgMatch = htmlStr.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i);
    if (imgMatch) {
      const src = decodeBasicHtmlAttr(imgMatch[1]);
      if (/^data:image\//i.test(src)) imageDataUrl = src;
      else if (/^https?:\/\//i.test(src)) imageUrl = src;
      const altMatch = htmlStr.match(/<img\b[^>]*\b(?:alt|title)=["']([^"']+)["']/i);
      if (altMatch) title = decodeBasicHtmlAttr(altMatch[1]).replace(/\s+/g, ' ').slice(0, 120);
    }
    const anchorMatch = htmlStr.match(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (anchorMatch) {
      const href = decodeBasicHtmlAttr(anchorMatch[1]);
      if (/^https?:\/\//i.test(href)) {
        linkUrl = href;
        const inner = String(anchorMatch[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (inner && inner !== href && !title) title = inner.slice(0, 120);
      }
    }
  }

  const plainUrlMatch = txt ? txt.match(/https?:\/\/[^\s"'<>]+/i) : null;
  const url = linkUrl || (plainUrlMatch ? plainUrlMatch[0] : '');
  return { url, videoUrl, imageUrl, imageDataUrl, text: txt, title };
}

function formatVaultStoreOutcome(storedItems, defaultChipPrefix = '📦 +LƯU') {
  const first = storedItems[0];
  const extraCount = storedItems.length > 1 ? ` (+${storedItems.length - 1} mục)` : '';
  let noun = 'dữ liệu';
  let chip = `${defaultChipPrefix} TỆP`;
  if (first.kind === 'link') {
    noun = first.mediaType === 'video' ? 'liên kết video' : (first.mediaType === 'image' ? 'liên kết ảnh' : 'liên kết');
    chip = first.mediaType === 'video' ? `${defaultChipPrefix} VIDEO` : `${defaultChipPrefix} LINK`;
  } else if (first.kind === 'image') {
    noun = 'hình ảnh';
    chip = `${defaultChipPrefix} ẢNH`;
  } else if (first.kind === 'video') {
    noun = 'video';
    chip = `${defaultChipPrefix} VIDEO`;
  } else if (first.kind === 'text') {
    noun = 'ghi chú';
    chip = `${defaultChipPrefix} GHI CHÚ`;
  } else {
    noun = 'tệp';
    chip = storedItems.length > 1 ? `📦 +${storedItems.length} MỤC` : `${defaultChipPrefix} TỆP`;
  }
  return { first, extraCount, noun, chip };
}

function createPeerActionHandler({
  peerSync,
  butler,
  pushState,
  createPeerPairToken,
  pickLocalFiles,
  readClipboardPayload,
  openPathNative,
  openExternalNative,
  forwardDropToChat,
}) {
  async function sharePathsToVault(rawPaths, { moveManaged = false, displayNames = [] } = {}) {
    const paths = (Array.isArray(rawPaths) ? rawPaths : [rawPaths])
      .map((p) => String(p || '').trim())
      .filter(Boolean);
    if (!paths.length) {
      return { ok: false, kind: 'peer-vault-share', mood: 'alert', quip: 'Chưa có đường dẫn tệp để đưa vào Kho Dữ Liệu.' };
    }
    const items = [];
    const failed = [];
    for (let i = 0; i < paths.length; i += 1) {
      const p = paths[i];
      const displayName = Array.isArray(displayNames) && displayNames[i] ? String(displayNames[i]).trim() : '';
      const r = await peerSync.shareLocalFileToVault(p, {
        copyToManaged: moveManaged,
        displayName,
      });
      if (r?.ok && r.item) {
        items.push(r.item);
        if (moveManaged && (p.includes('fairy-hdd-drops') || basename(p).startsWith('fairy-clip-'))) {
          try { unlinkSync(p); } catch {}
        }
      } else {
        failed.push({ path: p, error: r?.error || 'failed' });
      }
    }
    if (typeof pushState === 'function') pushState();
    if (!items.length) {
      return {
        ok: false,
        kind: 'peer-vault-share',
        items: [],
        failed,
        peerSync: peerSync.getStatusSnapshot(),
        mood: 'alert',
        quip: `Không thể đưa tệp vào Kho Dữ Liệu (${failed[0]?.error || 'lỗi'}).`,
      };
    }
    const first = items[0];
    const extraCount = items.length > 1 ? ` (+${items.length - 1} mục)` : '';
    const chip = first.kind === 'image'
      ? `📦 +${items.length} ẢNH`
      : first.kind === 'video'
        ? `📦 +${items.length} VIDEO`
        : `📦 +${items.length} KHO TỆP`;
    return {
      ok: true,
      kind: 'peer-vault-share',
      items,
      count: items.length,
      failed,
      peerSync: peerSync.getStatusSnapshot(),
      mood: 'smug',
      quip: `— Ting~ Đã lưu ${first.name}${extraCount} vào Kho Dữ Liệu H.D.D.`,
      chip,
    };
  }

  return async function handlePeerButlerAction(action, req = {}) {
    if (!peerSync) return null;

    if (action === 'drop-payload') {
      const reqPaths = Array.isArray(req?.paths)
        ? req.paths.filter((p) => typeof p === 'string' && p.trim())
        : [];
      const isChatTarget = req?.target === 'chat';
      const remoteForwarding = peerSync.shouldForwardDropToHub();
      const maxChatFileBytes = remoteForwarding ? 10 * 1024 * 1024 : (isChatTarget ? 25 * 1024 * 1024 : 10 * 1024 * 1024);
      const heavyPaths = [];
      const lightPaths = [];
      for (const p of reqPaths) {
        try {
          if (existsSync(p)) {
            const st = statSync(p);
            if (st.isFile() && st.size > maxChatFileBytes) {
              heavyPaths.push(p);
              continue;
            }
          }
        } catch {}
        lightPaths.push(p);
      }
      if (heavyPaths.length > 0 && (peerSync.getStatusSnapshot().enabled || isChatTarget)) {
        const vaultRes = await sharePathsToVault(heavyPaths);
        if (!lightPaths.length && !req?.text && !req?.url && !req?.videoUrl && !req?.imageUrl && !req?.imageDataUrl && !req?.fromClipboard) {
          return vaultRes;
        }
        req = { ...req, paths: lightPaths };
      }
      if (remoteForwarding) {
        const fwd = await peerSync.forwardDropToHub(req);
        if (fwd && fwd.ok && fwd.result) return fwd.result;
        if (fwd && fwd.ok) {
          return {
            ok: true,
            kind: 'drop-payload',
            mood: 'done',
            quip: '— Ting~ Đã gửi dữ liệu từ máy phụ sang thanh chat Antigravity trên PC.',
            chip: '+ĐÃ GỬI VỀ PC',
          };
        }
        return {
          ok: false,
          kind: 'drop-payload',
          mood: 'alert',
          quip: `Không chuyển được dữ liệu sang PC (${fwd?.error || 'mất kết nối'}).`,
        };
      }
    }

    if (action === 'peer-vault-store') {
      const reqPaths = Array.isArray(req?.paths)
        ? req.paths.filter((p) => typeof p === 'string' && p.trim())
        : (req?.path ? [String(req.path).trim()] : []);
      const storedItems = [];
      const failed = [];
      if (reqPaths.length > 0) {
        const filesRes = await sharePathsToVault(reqPaths, {
          moveManaged: Boolean(req?.moveManaged),
          displayNames: Array.isArray(req?.displayNames) ? req.displayNames : [],
        });
        if (Array.isArray(filesRes.items)) storedItems.push(...filesRes.items);
        if (Array.isArray(filesRes.failed)) failed.push(...filesRes.failed);
      }
      const hasDataFields = Boolean(
        String(req?.imageDataUrl || '').trim() ||
        String(req?.imageUrl || '').trim() ||
        String(req?.videoUrl || '').trim() ||
        String(req?.url || '').trim() ||
        String(req?.text || req?.content || '').trim(),
      );
      if (hasDataFields) {
        const dataRes = await peerSync.saveDataToVault({
          url: req?.url || '',
          videoUrl: req?.videoUrl || '',
          text: req?.text || req?.content || '',
          title: req?.title || req?.name || '',
          imageUrl: req?.imageUrl || '',
          imageDataUrl: req?.imageDataUrl || '',
        });
        if (dataRes?.ok && dataRes.item) storedItems.push(dataRes.item);
        else failed.push({ error: dataRes?.error || 'save_data_failed' });
      }
      if (typeof pushState === 'function') pushState();
      if (!storedItems.length) {
        return {
          ok: false,
          kind: 'peer-vault-store',
          items: [],
          failed,
          peerSync: peerSync.getStatusSnapshot(),
          mood: 'alert',
          quip: `Chưa lưu được dữ liệu vào Kho (${failed[0]?.error || 'dữ liệu trống'}).`,
          chip: 'LỖI LƯU KHO',
        };
      }
      const { first, extraCount, noun, chip } = formatVaultStoreOutcome(storedItems);
      return {
        ok: true,
        kind: 'peer-vault-store',
        items: storedItems,
        count: storedItems.length,
        failed,
        peerSync: peerSync.getStatusSnapshot(),
        mood: 'smug',
        quip: `— Ting~ Đã lưu ${noun} ${first.name}${extraCount} vào Kho Dữ Liệu H.D.D.`,
        chip,
      };
    }

    if (action === 'peer-vault-paste-clipboard') {
      const clip = req?.clipboardPayload || (typeof readClipboardPayload === 'function' ? await readClipboardPayload() : null);
      const storedItems = [];
      const failed = [];
      try {
        if (clip && clip.kind === 'files' && Array.isArray(clip.paths) && clip.paths.length > 0) {
          const filesRes = await sharePathsToVault(clip.paths);
          if (Array.isArray(filesRes.items)) storedItems.push(...filesRes.items);
          if (Array.isArray(filesRes.failed)) failed.push(...filesRes.failed);
        } else if (clip && clip.kind === 'image-file' && clip.path) {
          const imgRes = await sharePathsToVault([clip.path], {
            moveManaged: true,
            displayNames: [clip.displayName || 'clipboard-image.png'],
          });
          if (Array.isArray(imgRes.items)) storedItems.push(...imgRes.items);
          if (Array.isArray(imgRes.failed)) failed.push(...imgRes.failed);
        } else if (clip && clip.kind === 'text') {
          const media = extractClipboardPayloadMedia(clip.html, clip.text);
          if (media.url || media.videoUrl || media.imageUrl || media.imageDataUrl || media.text) {
            const dataRes = await peerSync.saveDataToVault(media);
            if (dataRes?.ok && dataRes.item) storedItems.push(dataRes.item);
            else failed.push({ error: dataRes?.error || 'save_data_failed' });
          }
        }
      } finally {
        if (clip && clip.kind === 'image-file' && clip.path && basename(String(clip.path)).startsWith('fairy-clip-')) {
          try { unlinkSync(clip.path); } catch {}
        }
      }

      if (typeof pushState === 'function') pushState();
      if (!storedItems.length) {
        return {
          ok: false,
          kind: 'peer-vault-paste-clipboard',
          empty: !failed.length,
          items: [],
          failed,
          peerSync: peerSync.getStatusSnapshot(),
          mood: failed.length ? 'alert' : 'neutral',
          quip: failed.length
            ? `Chưa dán được từ Clipboard (${failed[0]?.error || 'lỗi'}).`
            : 'Clipboard hiện đang trống, chưa có tệp, ảnh hay liên kết để dán vào Kho Dữ Liệu H.D.D.',
          chip: failed.length ? 'LỖI DÁN' : 'CLIP TRỐNG',
        };
      }
      const { first, extraCount, noun } = formatVaultStoreOutcome(storedItems, '📋 +DÁN');
      return {
        ok: true,
        kind: 'peer-vault-paste-clipboard',
        items: storedItems,
        count: storedItems.length,
        failed,
        peerSync: peerSync.getStatusSnapshot(),
        mood: 'smug',
        quip: `— Ting~ Đã dán ${noun} ${first.name}${extraCount} vào Kho Dữ Liệu H.D.D.`,
        chip: '📋 +DÁN KHO',
      };
    }

    if (action === 'peer-vault-open-url') {
      const safeUrl = isSafeHttpUrl(req?.url);
      if (!safeUrl) {
        return {
          ok: false,
          kind: 'peer-vault-open-url',
          mood: 'alert',
          quip: 'Hệ thống chỉ mở liên kết HTTP/HTTPS hợp lệ.',
        };
      }
      if (typeof openExternalNative !== 'function') {
        return {
          ok: false,
          kind: 'peer-vault-open-url',
          mood: 'alert',
          quip: 'Thiết bị chưa hỗ trợ mở trình duyệt ngoài.',
        };
      }
      try {
        await openExternalNative(safeUrl);
        return {
          ok: true,
          kind: 'peer-vault-open-url',
          url: safeUrl,
          mood: 'done',
          quip: `🌐 Đã mở liên kết ${deriveLinkDisplayName(safeUrl)} trong trình duyệt.`,
          chip: '🌐 ĐÃ MỞ LINK',
        };
      } catch (err) {
        return {
          ok: false,
          kind: 'peer-vault-open-url',
          mood: 'alert',
          quip: `Không mở được liên kết (${err?.message || 'lỗi'}).`,
        };
      }
    }

    if (action === 'peer-vault-to-chat') {
      const entry = peerSync.getVaultItemForChat(req?.id);
      if (!entry || !entry.item) {
        return {
          ok: false,
          kind: 'peer-vault-to-chat',
          mood: 'alert',
          quip: 'Không tìm thấy mục dữ liệu trong Kho Dữ Liệu H.D.D.',
        };
      }
      const { item, localPath } = entry;
      if (peerSync.shouldForwardDropToHub()) {
        const fwd = await peerSync.forwardDropToHub({
          vaultItemId: item.id,
          url: item.url || '',
          text: item.content || '',
          persona: req?.persona,
          target: 'chat',
        });
        if (fwd?.ok && fwd.result) return fwd.result;
        return {
          ok: Boolean(fwd?.ok),
          kind: 'peer-vault-to-chat',
          mood: fwd?.ok ? 'done' : 'alert',
          quip: fwd?.ok
            ? `— Ting~ Đã chuyển ${item.name} sang thanh chat Antigravity trên PC.`
            : `Không đưa được dữ liệu vào chat PC (${fwd?.error || 'mất kết nối'}).`,
          chip: fwd?.ok ? '💬 ĐÃ ĐƯA VÀO CHAT' : 'LỖI CHAT',
        };
      }
      let dropReq = null;
      if (item.kind === 'link') {
        dropReq = { url: item.url, text: item.content || item.url };
      } else if (item.kind === 'text') {
        dropReq = { text: item.content || item.name };
      } else if (localPath && existsSync(localPath)) {
        dropReq = { paths: [localPath] };
      } else if (item.sourceUrl && isSafeHttpUrl(item.sourceUrl)) {
        dropReq = { url: item.sourceUrl, text: item.name };
      } else {
        return {
          ok: false,
          kind: 'peer-vault-to-chat',
          mood: 'alert',
          quip: 'Không tìm thấy tệp gốc trên máy để đưa vào khung chat.',
        };
      }
      if (typeof forwardDropToChat !== 'function') {
        return {
          ok: false,
          kind: 'peer-vault-to-chat',
          mood: 'alert',
          quip: 'Kênh chuyển vào khung chat Antigravity hiện chưa sẵn sàng.',
        };
      }
      return forwardDropToChat({
        ...dropReq,
        target: 'chat',
        persona: req?.persona,
        conversationId: req?.conversationId || '',
      });
    }

    if (action === 'peer-vault-prepare-drag') {
      const prep = await peerSync.prepareVaultDragFile(req?.id);
      if (typeof pushState === 'function') pushState();
      return {
        ok: Boolean(prep?.ok),
        kind: 'peer-vault-prepare-drag',
        ...prep,
        peerSync: peerSync.getStatusSnapshot(),
        mood: prep?.ok ? 'smug' : 'alert',
        quip: prep?.ok
          ? (prep.isData || prep.cached ? '' : `— Đã tải đệm ${prep.item?.name || 'tệp'}, sẵn sàng kéo thả ra ngoài.`)
          : `Chưa thể chuẩn bị kéo tệp (${prep?.error || 'lỗi'}).`,
        chip: prep?.ok ? '✅ SẴN SÀNG KÉO' : 'LỖI ĐỆM',
      };
    }

    if (action === 'peer-update-config') {
      const patch = req?.peerSync && typeof req.peerSync === 'object' ? req.peerSync : req;
      butler.updatePrefs({ peerSync: patch });
      peerSync.reconfigure();
      if (typeof pushState === 'function') pushState();
      const st = peerSync.getStatusSnapshot();
      return {
        ok: true,
        kind: 'peer-config',
        peerSync: st,
        mood: 'smug',
        quip: st.role === 'hub'
          ? `— Đã cập nhật Hub Tailscale (${st.tailscaleIp || st.hubHost}:${st.port} · Mã ${st.pairToken}).`
          : `— Đã lưu kết nối tới Hub ${st.hubHost}:${st.port}.`,
        chip: st.connected ? '🌐 ĐÃ KẾT NỐI' : '🌐 ĐÃ LƯU',
      };
    }

    if (action === 'peer-regen-token') {
      const token = typeof createPeerPairToken === 'function' ? createPeerPairToken() : randomBytes(3).toString('hex').toUpperCase();
      butler.updatePrefs({ peerSync: { pairToken: token } });
      peerSync.reconfigure();
      if (typeof pushState === 'function') pushState();
      return {
        ok: true,
        kind: 'peer-token',
        pairToken: token,
        peerSync: peerSync.getStatusSnapshot(),
        mood: 'smug',
        quip: `— Đã tạo mã ghép đôi mới: ${token}. Nhập mã này trên máy kia để kết nối.`,
        chip: `MÃ ${token}`,
      };
    }

    if (action === 'peer-discover') {
      const peers = await peerSync.refreshDiscoveredPeers();
      return {
        ok: true,
        kind: 'peer-discover',
        peers,
        peerSync: peerSync.getStatusSnapshot(),
        mood: peers.length ? 'smug' : 'idle',
        quip: peers.length
          ? `🌐 Đã tìm thấy ${peers.filter((p) => p.online).length}/${peers.length} thiết bị Tailscale.`
          : 'Không thấy thiết bị Tailscale khác. Hãy chắc chắn Tailscale đang bật.',
        chip: `${peers.length} MÁY`,
      };
    }

    if (action === 'peer-ping') {
      const res = await peerSync.pingPeer();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-ping',
        ...res,
        mood: res?.ok ? 'smug' : 'alert',
        quip: res?.ok
          ? `— Ting~ Tín hiệu Tailscale ổn định (${res.latencyMs ? `${res.latencyMs}ms` : 'OK'}).`
          : `Chưa bắt tay được với máy bên kia (${res?.error || 'chưa kết nối'}).`,
        chip: res?.latencyMs ? `${res.latencyMs}ms` : (res?.ok ? 'PONG' : 'OFFLINE'),
      };
    }

    if (action === 'peer-jump') {
      const res = peerSync.requestPortalJump({
        persona: req?.persona || 'both',
        fromEdge: req?.fromEdge,
        yRatio: req?.yRatio,
      });
      if (typeof pushState === 'function') pushState();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-jump',
        ...res,
        mood: res?.ok ? 'smug' : 'alert',
        quip: res?.ok ? '— Đang bước qua Cổng Hollow sang máy kia.' : 'Chưa kết nối với máy kia để dịch chuyển.',
        chip: res?.ok ? '🌀 PORTAL JUMP' : 'CHƯA KẾT NỐI',
      };
    }

    if (action === 'peer-recall') {
      const res = peerSync.requestRecall({ persona: req?.persona || 'both', yRatio: req?.yRatio });
      if (typeof pushState === 'function') pushState();
      if (res?.inTransit || res?.queued) {
        return {
          ok: true,
          kind: 'peer-recall',
          ...res,
          mood: 'smug',
          quip: '',
          chip: '🌀 ĐANG TRIỆU HỒI',
        };
      }
      if (res?.alreadyLocal) {
        return {
          ok: true,
          kind: 'peer-recall',
          ...res,
          mood: 'idle',
          quip: '',
          chip: 'ĐÃ Ở MÁY NÀY',
        };
      }
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-recall',
        ...res,
        mood: res?.ok ? 'smug' : 'alert',
        quip: res?.ok ? '— Ting~ Đã triệu hồi về màn hình này, thưa Master.' : 'Chưa kết nối với máy kia.',
        chip: res?.ok ? '🧲 ĐÃ TRIỆU HỒI' : 'CHƯA KẾT NỐI',
      };
    }

    if (action === 'peer-split-duo') {
      butler.updatePrefs({ duoMode: true });
      const res = peerSync.requestSplitDuo();
      if (typeof pushState === 'function') pushState();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-split-duo',
        ...res,
        mood: res?.ok ? 'smug' : 'alert',
        quip: res?.ok
          ? '— Kích hoạt Tách đôi Song AI: Fairy trực bên này, Youkai trấn giữ máy kia.'
          : 'Cần kết nối Tailscale giữa hai máy trước khi tách đôi.',
        chip: res?.ok ? '⚔ TÁCH ĐÔI AI' : 'CHƯA KẾT NỐI',
      };
    }

    if (action === 'peer-vault-share') {
      return sharePathsToVault(req?.paths || (req?.path ? [req.path] : []));
    }

    if (action === 'peer-vault-pick') {
      if (typeof pickLocalFiles !== 'function') {
        return {
          ok: false,
          kind: 'peer-vault-pick',
          mood: 'alert',
          quip: 'Thiết bị chưa hỗ trợ hộp thoại chọn tệp gốc.',
        };
      }
      const picked = await pickLocalFiles();
      if (!Array.isArray(picked) || !picked.length) {
        return { ok: true, kind: 'peer-vault-pick', canceled: true, mood: 'idle' };
      }
      return sharePathsToVault(picked);
    }

    if (action === 'peer-vault-download') {
      const res = await peerSync.downloadVaultItem(req?.id, req?.destDir || '');
      if (res?.ok && req?.openAfter && typeof openPathNative === 'function' && res.filePath) {
        await openPathNative(res.filePath);
      }
      if (typeof pushState === 'function') pushState();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-vault-download',
        ...res,
        peerSync: peerSync.getStatusSnapshot(),
        mood: res?.ok ? 'done' : 'alert',
        quip: res?.ok
          ? (res.alreadyLocal
            ? `— Tệp ${res.item?.name || ''} đang nằm trực tiếp trên máy này.`
            : `— Ting~ Đã tải xong ${res.item?.name || 'tệp'} về thư mục Downloads.`)
          : `Không tải được tệp (${res?.error || 'lỗi'}).`,
        chip: res?.ok ? '✅ ĐÃ TẢI' : 'LỖI TẢI',
      };
    }

    if (action === 'peer-vault-remove') {
      const res = await peerSync.removeVaultItem(req?.id);
      if (typeof pushState === 'function') pushState();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-vault-remove',
        ...res,
        peerSync: peerSync.getStatusSnapshot(),
        mood: res?.ok ? 'smug' : 'alert',
        quip: res?.ok ? 'Đã gỡ tệp khỏi Kho Tệp H.D.D.' : `Không gỡ được tệp (${res?.error || 'lỗi'}).`,
        chip: res?.ok ? 'ĐÃ GỠ' : 'LỖI',
      };
    }

    if (action === 'peer-vault-refresh') {
      const res = await peerSync.refreshVaultList();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-vault-refresh',
        ...res,
        peerSync: peerSync.getStatusSnapshot(),
        mood: 'idle',
      };
    }

    if (action === 'peer-vault-open-downloads') {
      const st = peerSync.getStatusSnapshot();
      const target = String(req?.filePath || st.downloadsDir || '').trim();
      if (target && !req?.filePath) {
        try { mkdirSync(target, { recursive: true }); } catch {}
      }
      const openErr = typeof openPathNative === 'function'
        ? await openPathNative(target)
        : 'unsupported';
      return {
        ok: !openErr,
        kind: 'peer-vault-open-downloads',
        filePath: target,
        mood: openErr ? 'alert' : 'done',
        quip: openErr ? 'Không mở được thư mục tải xuống.' : '— Đã mở thư mục tải xuống cho ngài.',
      };
    }

    if (action === 'peer-code-sync') {
      const res = await peerSync.requestCodeSync({ mode: req?.mode || 'auto' });
      if (typeof pushState === 'function') pushState();
      return {
        ok: Boolean(res?.ok),
        kind: 'peer-code-sync',
        ...res,
        peerSync: peerSync.getStatusSnapshot(),
        mood: res?.ok ? 'smug' : 'alert',
        quip: res?.ok
          ? (res.mode === 'push'
            ? `— Ting~ Đã đẩy ${res.sentCount || 0} tệp mã nguồn sang máy kia để tự cập nhật.`
            : '— Đã đồng bộ bảng băm mã nguồn giữa hai máy.')
          : `Chưa thể đồng bộ mã (${res?.error || 'chưa kết nối'}).`,
        chip: res?.ok ? '🔄 ĐÃ ĐỒNG BỘ' : 'CHƯA KẾT NỐI',
      };
    }

    return null;
  };
}

module.exports = {
  isTailscaleIp,
  detectTailscaleIp,
  discoverTailscalePeers,
  encodeWsFrame,
  createWsFrameParser,
  concatWavBuffers,
  computePeerStatusSig,
  createPeerActionHandler,
  createPeerSyncManager,
};
