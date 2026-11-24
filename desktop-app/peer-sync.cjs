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
const { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const { basename, join } = require('node:path');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD_BYTES = 2 * 1024 * 1024;
const MAX_HTTP_DROP_BYTES = 16 * 1024 * 1024;
const DISCONNECT_FAILSAFE_MS = 15_000;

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
  const bindHostOverride = String(opts.bindHost || '').trim();
  const disconnectFailsafeMs = Number(opts.disconnectFailsafeMs) || DISCONNECT_FAILSAFE_MS;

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
  let latencyMs = 0;
  let hostStateSnapshot = null;
  let lastBroadcastSig = '';
  let peerAudioSeq = 0;

  // Hub state: map of connected satellite devices keyed by deviceId
  const peers = new Map();
  const disconnectTimers = new Map();
  let owners = { fairy: '', youkai: '' };
  let hubInfo = { deviceId: '', deviceName: '', peerEdge: 'left' };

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
    };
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

  function isPersonaLocal(persona) {
    const cfg = readCfg();
    if (!isConnected()) return true;
    const p = persona === 'youkai' ? 'youkai' : 'fairy';
    ensureDefaultOwners();
    return owners[p] === cfg.deviceId;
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
        emitButlerEvent({
          kind: 'peer-portal-arrive',
          mood: 'smug',
          persona: ev.persona,
          entryEdge: ev.entryEdge,
          yRatio: ev.yRatio,
          fromDeviceName: ev.fromDeviceName || 'máy kia',
          quip: `— Ting~ Đã vượt Cổng Hollow từ ${ev.fromDeviceName || 'máy kia'} sang đây, thưa Master.`,
        });
      } else if (ev.type === 'portal-depart') {
        emitButlerEvent({
          kind: 'peer-portal-depart',
          mood: 'idle',
          persona: ev.persona,
          exitEdge: ev.exitEdge,
          yRatio: ev.yRatio,
          toDeviceName: ev.toDeviceName || 'máy kia',
          quip: `— Đã dịch chuyển ${ev.persona === 'youkai' ? 'Youkai' : 'Fairy'} sang ${ev.toDeviceName || 'máy kia'}.`,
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

  function applyHubRecall({ persona = 'both', targetDeviceId }) {
    const cfg = readCfg();
    ensureDefaultOwners();
    const dstId = targetDeviceId || cfg.deviceId;
    const cleanPersona = persona === 'fairy' || persona === 'youkai' ? persona : 'both';
    const prevFairy = owners.fairy;
    const prevYoukai = owners.youkai;

    if (cleanPersona === 'both') {
      owners.fairy = dstId;
      owners.youkai = dstId;
    } else {
      owners[cleanPersona] = dstId;
    }

    const dstEdge = dstId === cfg.deviceId ? cfg.peerEdge : (peers.get(dstId)?.peerEdge || oppositeEdge(cfg.peerEdge));
    const dstName = dstId === cfg.deviceId ? cfg.deviceName : (peers.get(dstId)?.deviceName || 'Satellite');
    const prevRemote = prevFairy !== dstId ? prevFairy : (prevYoukai !== dstId ? prevYoukai : '');

    broadcastToPeers({ type: 'owners-sync', owners });
    if (prevRemote && prevRemote !== dstId) {
      sendPortalEventToDevice(prevRemote, {
        type: 'portal-depart',
        persona: cleanPersona,
        exitEdge: oppositeEdge(dstEdge),
        yRatio: 0.5,
        toDeviceId: dstId,
        toDeviceName: dstName,
        owners,
      });
    }
    sendPortalEventToDevice(dstId, {
      type: 'portal-arrive',
      persona: cleanPersona,
      entryEdge: dstEdge,
      yRatio: 0.5,
      fromDeviceName: prevRemote === cfg.deviceId ? cfg.deviceName : (peers.get(prevRemote)?.deviceName || 'máy kia'),
      owners,
    });
    pushState();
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

    broadcastToPeers({ type: 'owners-sync', owners });
    sendPortalEventToDevice(youkaiDev, {
      type: 'portal-arrive',
      persona: 'youkai',
      entryEdge: youkaiDev === cfg.deviceId ? cfg.peerEdge : (peer.peerEdge || oppositeEdge(cfg.peerEdge)),
      yRatio: 0.52,
      fromDeviceName: fairyDev === cfg.deviceId ? cfg.deviceName : peer.deviceName,
      owners,
    });
    pushState();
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

    const srv = http.createServer(async (req, res) => {
      const liveCfg = readCfg();
      const token = extractTokenFromReq(req);
      if (!verifyToken(liveCfg.pairToken, token)) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'unauthorized' }));
        return;
      }

      const urlPath = (req.url || '/').split('?')[0];
      if (req.method === 'GET' && urlPath === '/api/peer/ping') {
        ensureDefaultOwners();
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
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
        }));
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/api/peer/voice/')) {
        const fileName = urlPath.slice('/api/peer/voice/'.length);
        if (!voiceDir || !/^[A-Za-z0-9_-]+\.wav$/i.test(fileName)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const filePath = join(voiceDir, fileName);
        if (!existsSync(filePath)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        try {
          const data = readFileSync(filePath);
          res.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': String(data.length),
            'Cache-Control': 'no-cache',
          });
          res.end(data);
        } catch {
          res.writeHead(500);
          res.end('Read error');
        }
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/peer/tts') {
        if (!synthesizeWavForPeer) {
          res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'tts_unsupported' }));
          return;
        }
        try {
          const body = await readJsonBody(req, 16 * 1024);
          const ttsRes = await synthesizeWavForPeer(body);
          if (!ttsRes || !ttsRes.ok || !Buffer.isBuffer(ttsRes.wavBuffer)) {
            res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: ttsRes?.error || 'tts_failed' }));
            return;
          }
          res.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': String(ttsRes.wavBuffer.length),
            'X-HDD-SeedVC': ttsRes.seedvc ? '1' : '0',
          });
          res.end(ttsRes.wavBuffer);
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || 'bad_request' }));
        }
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/peer/drop') {
        if (!handleRemoteDrop) {
          res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'drop_unsupported' }));
          return;
        }
        try {
          const body = await readJsonBody(req, MAX_HTTP_DROP_BYTES);
          const result = await handleRemoteDrop(body);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: Boolean(result?.ok !== false), result }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || 'drop_failed' }));
        }
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'not_found' }));
    });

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
            ws.sendJson({
              type: 'welcome',
              hubDeviceId: liveCfg.deviceId,
              hubDeviceName: liveCfg.deviceName,
              peerEdge: liveCfg.peerEdge,
              owners,
              hostState: hostStateSnapshot,
            });
            pushState();
            return;
          }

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
            hubInfo = {
              deviceId: String(msg.hubDeviceId || ''),
              deviceName: String(msg.hubDeviceName || cfg.hubHost),
              peerEdge: msg.peerEdge === 'right' ? 'right' : 'left',
            };
            if (msg.owners) owners = { ...msg.owners };
            if (msg.hostState) hostStateSnapshot = msg.hostState;
            ws.sendJson({ type: 'ping-rtt', ts: Date.now() });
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
            emitButlerEvent({
              kind: 'peer-portal-arrive',
              mood: 'smug',
              persona: msg.persona || 'both',
              entryEdge: msg.entryEdge || cfg.peerEdge,
              yRatio: Number(msg.yRatio) || 0.5,
              fromDeviceName: msg.fromDeviceName || hubInfo.deviceName || 'PC',
              quip: `— Ting~ Đã dịch chuyển từ ${msg.fromDeviceName || 'PC'} sang đây, thưa Master.`,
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
              toDeviceName: msg.toDeviceName || hubInfo.deviceName || 'PC',
              quip: `— Đã bước qua Cổng Hollow về ${msg.toDeviceName || 'PC'}.`,
            });
            pushState();
            return;
          }
          if (msg.type === 'remote-speak' && msg.wavPath) {
            downloadRemoteVoice(msg.wavPath, msg);
          }
        },
        onClose: () => {
          const wasConn = lastConnected;
          lastConnected = false;
          if (clientWs === ws) clientWs = null;
          clearClientTimers();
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
    if (!cfg.enabled) return;
    if (cfg.role === 'hub') startHubServer();
    else connectSatelliteClient();
  }

  function stop() {
    started = false;
    clearTimeout(hostRetryTimer);
    hostRetryTimer = null;
    clearClientTimers();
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

  function requestRecall({ persona = 'both' } = {}) {
    const cfg = readCfg();
    if (!isConnected()) return { ok: false, error: 'not_connected' };
    if (cfg.role === 'hub') {
      return applyHubRecall({ persona, targetDeviceId: cfg.deviceId });
    }
    clientWs.sendJson({ type: 'recall', persona, targetDeviceId: cfg.deviceId });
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
      text: String(payload.text || ''),
      url: String(payload.url || ''),
      imageUrl: String(payload.imageUrl || ''),
      imageDataUrl: String(payload.imageDataUrl || ''),
      persona: payload.persona === 'youkai' ? 'youkai' : 'fairy',
      fromClipboard: Boolean(payload.fromClipboard),
      autoSend: payload.autoSend,
      fileName: '',
      fileBase64: '',
    };
    const paths = Array.isArray(payload.paths) ? payload.paths : [];
    if (paths.length > 0 && existsSync(paths[0])) {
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

  async function refreshDiscoveredPeers() {
    discoveredPeers = await discoverTailscalePeers();
    pushState();
    return discoveredPeers;
  }

  function getStatusSnapshot() {
    const cfg = readCfg();
    ensureDefaultOwners();
    const activePeer = getActivePeer();
    const connected = isConnected();
    const localFairy = isPersonaLocal('fairy');
    const localYoukai = isPersonaLocal('youkai');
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
      connected,
      peerName: cfg.role === 'hub' ? (activePeer?.deviceName || '') : (connected ? (hubInfo.deviceName || cfg.hubHost) : ''),
      peerIp: cfg.role === 'hub' ? (activePeer?.ip || '') : (connected ? cfg.hubHost : ''),
      peerOs: cfg.role === 'hub' ? (activePeer?.platform || '') : (connected ? 'windows' : ''),
      latencyMs,
      owners: { ...owners },
      localPersonas: { fairy: localFairy, youkai: localYoukai },
      remoteHasAny: connected && (!localFairy || !localYoukai),
      hostState: cfg.role === 'satellite' ? hostStateSnapshot : null,
      discoveredPeers,
    };
  }

  return {
    start,
    stop,
    reconfigure,
    isConnected,
    isPersonaLocal,
    shouldUseRemoteTts,
    shouldForwardDropToHub,
    requestPortalJump,
    requestRecall,
    requestSplitDuo,
    broadcastHostState,
    sendRemoteSpeakChunk,
    requestRemoteTts,
    forwardDropToHub,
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
    ps.peerName || '',
    ps.latencyMs || 0,
    ps.bindError || '',
    lp.fairy ? 1 : 0,
    lp.youkai ? 1 : 0,
    ps.discoveredPeers?.length || 0,
    hs,
  ].join(':');
}

function createPeerActionHandler({ peerSync, butler, pushState, createPeerPairToken }) {
  return async function handlePeerButlerAction(action, req = {}) {
    if (!peerSync) return null;

    if (action === 'drop-payload' && peerSync.shouldForwardDropToHub()) {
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
      const res = peerSync.requestRecall({ persona: req?.persona || 'both' });
      if (typeof pushState === 'function') pushState();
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
