/* Fairy III · H.D.D Desktop Overlay Frontend (Vietnamese)
 * Full Fairy-DSH visual engine: HALO_SVG (229 scanlines), PULSE_SVG (5 concentric waves),
 * dual glitch system (threads SVG turbulence + 5-slice lockLashFrame blocks), 2-burst state
 * transitions, master cubic-bezier RAF clock, gaze tracking, and 8 expressions.
 */
(() => {
  const KEYS = {
    autoBoot: 'fairy.desktop.autoBoot',
    volume: 'fairy.desktop.volume',
    drag: 'fairy.desktop.drag',
    chrome: 'fairy.desktop.chrome',
    theme: 'fairy.desktop.theme',
    rate: 'fairy.desktop.rate',
    pos: 'fairy.desktop.dockPos',
    dblAction: 'fairy.desktop.dblAction',
    tts: 'fairy.desktop.tts',
    autoMute: 'fairy.desktop.autoMute',
    persona: 'fairy.desktop.persona',
  };
  const DBL_ACTIONS = ['voice-mode', 'hybrid-chat', 'instant-butler', 'win-voice', 'focus-chat', 'toggle-bubble'];
  const FORCE_BOOT_PARAM = new URLSearchParams(window.location.search).get('boot') === '1';
  const HOLD_DRAG_MS = 220;
  const DBL_CLICK_MS = 300;

  function buildHaloSvg(uid) {
    const paths = new Map();
    for (let y = -34; y <= 194; y += 1) {
      const t = y + 34;
      const leftWave = (Math.sin(t * 0.082 - 1.1) + 0.55 * Math.sin(t * 0.151 + 2.4) + 1.55) / 3.1;
      const rightWave = (Math.sin(t * 0.097 + 2.2) + 0.5 * Math.sin(t * 0.137 - 1.7) + 1.5) / 3;
      const leftLength = 158 + leftWave * 56;
      const rightLength = 158 + rightWave * 56;
      const length = leftLength + rightLength;
      const brightness = 0.5 + ((leftWave + rightWave) * 0.5) * 0.5;
      const x = 80 - leftLength;
      const bucket = Math.max(0.5, Math.min(1, Math.round(brightness * 8) / 8)).toFixed(3);
      if (!paths.has(bucket)) paths.set(bucket, []);
      paths.get(bucket).push(`M${x.toFixed(2)} ${(y + 0.25).toFixed(2)}h${length.toFixed(2)}`);
    }
    const lineSvg = Array.from(paths.entries())
      .map(([op, segs]) => `<path d="${segs.join('')}" fill="none" stroke="currentColor" stroke-width=".62" stroke-linecap="butt" opacity="${op}"/>`)
      .join('');
    return `<svg class="fz3-halo-layer" viewBox="-180 -70 520 320" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" role="presentation"><defs><radialGradient id="${uid}-halo-fade" gradientUnits="userSpaceOnUse" color-interpolation="linearRGB" cx="80" cy="80" r="124"><stop offset="0" stop-color="black"/><stop offset=".44" stop-color="black"/><stop offset=".45" stop-color="white" stop-opacity=".08"/><stop offset=".46" stop-color="white" stop-opacity=".30"/><stop offset=".47" stop-color="white" stop-opacity=".65"/><stop offset=".48" stop-color="white"/><stop offset=".52" stop-color="white" stop-opacity=".72"/><stop offset=".56" stop-color="white" stop-opacity=".56"/><stop offset=".60" stop-color="white" stop-opacity=".44"/><stop offset=".65" stop-color="white" stop-opacity=".30"/><stop offset=".71" stop-color="white" stop-opacity=".19"/><stop offset=".77" stop-color="white" stop-opacity=".135"/><stop offset=".83" stop-color="white" stop-opacity=".09"/><stop offset=".89" stop-color="white" stop-opacity=".058"/><stop offset=".95" stop-color="white" stop-opacity=".019"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient><mask id="${uid}-halo-mask" mask-type="luminance" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-260" y="-120" width="680" height="440"><rect x="-260" y="-120" width="680" height="440" fill="url(#${uid}-halo-fade)"/></mask></defs><g mask="url(#${uid}-halo-mask)" opacity=".99">${lineSvg}</g></svg>`;
  }

  const PULSE_SVG = `<svg class="fz3-pulse-layer" viewBox="-160 -160 480 480" xmlns="http://www.w3.org/2000/svg" role="presentation"><g class="fz3-lash-pulse" fill="none" stroke="currentColor"><g class="fz3-lash-pulse-wave"><circle cx="80" cy="80" r="52" stroke-width="20" stroke-opacity=".05"/><circle cx="80" cy="80" r="52" stroke-width="16" stroke-opacity=".06"/><circle cx="80" cy="80" r="52" stroke-width="12" stroke-opacity=".08"/><circle cx="80" cy="80" r="52" stroke-width="8" stroke-opacity=".10"/><circle cx="80" cy="80" r="52" stroke-width="4.5" stroke-opacity=".09"/></g></g></svg>`;

  /* SPDX-License-Identifier: Apache-2.0 Adapted from Fairy-DSH, Copyright 2026 Chengzhibense. */
  function buildMainEyeSvg(uid) {
    return `<!-- SPDX-License-Identifier: Apache-2.0 Adapted from Fairy-DSH, Copyright 2026 Chengzhibense. --><svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-1 -1 162 162"><defs><linearGradient id="${uid}-outer-grad" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#4053f0"/><stop offset=".54" stop-color="#3045dc"/><stop offset="1" stop-color="#3d50c8"/></linearGradient><radialGradient id="${uid}-sclera-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="56" color-interpolation="linearRGB"><stop offset=".82" stop-color="#ffffff" stop-opacity="0"/><stop offset=".864" stop-color="#ffffff" stop-opacity=".22"/><stop offset=".875" stop-color="#ffffff" stop-opacity=".28"/><stop offset=".89" stop-color="#ffffff" stop-opacity=".19"/><stop offset=".91" stop-color="#ffffff" stop-opacity=".11"/><stop offset=".94" stop-color="#ffffff" stop-opacity=".07"/><stop offset=".96" stop-color="#ffffff" stop-opacity=".035"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-outer-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="79" color-interpolation="linearRGB"><stop offset=".80" stop-color="#c9f8ff" stop-opacity="0"/><stop offset=".84" stop-color="#c9f8ff" stop-opacity=".10"/><stop offset=".868" stop-color="#c9f8ff" stop-opacity=".28"/><stop offset=".90" stop-color="#c9f8ff" stop-opacity=".18"/><stop offset=".95" stop-color="#c9f8ff" stop-opacity=".06"/><stop offset=".99" stop-color="#c9f8ff" stop-opacity=".02"/><stop offset="1" stop-color="#c9f8ff" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-hl-halo" gradientUnits="userSpaceOnUse" cx="98" cy="100.5" r="18" color-interpolation="linearRGB"><stop offset=".53" stop-color="#f5f8fd" stop-opacity="0"/><stop offset=".56" stop-color="#f5f8fd" stop-opacity=".16"/><stop offset=".611" stop-color="#f5f8fd" stop-opacity=".43"/><stop offset=".72" stop-color="#f5f8fd" stop-opacity=".19"/><stop offset=".77" stop-color="#f5f8fd" stop-opacity=".12"/><stop offset=".83" stop-color="#f5f8fd" stop-opacity=".055"/><stop offset=".89" stop-color="#f5f8fd" stop-opacity=".02"/><stop offset=".96" stop-color="#f5f8fd" stop-opacity=".004"/><stop offset="1" stop-color="#f5f8fd" stop-opacity="0"/></radialGradient><pattern id="${uid}-lines" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#c9f8ff" opacity=".055"/></pattern><filter id="${uid}-interference" x="-30%" y="0%" width="160%" height="100%" filterRes="96 72" color-interpolation-filters="sRGB"><feTurbulence class="fz3-noise-el" type="fractalNoise" baseFrequency=".012 .72" numOctaves="1" seed="1" result="noise"/><feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 0 0 .5  0 0 0 1 0" result="horizontal-noise"/><feDisplacementMap class="fz3-displace-el" in="SourceGraphic" in2="horizontal-noise" scale="5" xChannelSelector="R" yChannelSelector="B"/></filter><clipPath id="${uid}-disc-clip"><circle cx="80" cy="80" r="67"/></clipPath><clipPath id="${uid}-lid-clip"><circle cx="80" cy="80" r="56"/></clipPath><clipPath id="${uid}-slice-1"><rect x="2" y="12" width="156" height="25"/></clipPath><clipPath id="${uid}-slice-2"><rect x="2" y="37" width="156" height="28"/></clipPath><clipPath id="${uid}-slice-3"><rect x="2" y="65" width="156" height="26"/></clipPath><clipPath id="${uid}-slice-4"><rect x="2" y="91" width="156" height="30"/></clipPath><clipPath id="${uid}-slice-5"><rect x="2" y="121" width="156" height="27"/></clipPath></defs><g class="fz3-p-body"><circle cx="80" cy="80" r="79" fill="url(#${uid}-outer-halo)"/><g class="fz3-signal" data-uid="${uid}"><g id="${uid}-image" class="fz3-image"><circle cx="80" cy="80" r="68" fill="none" stroke="#dceaff" stroke-width="1.8"/><circle class="fz3-outer-disc" cx="80" cy="80" r="68" fill="url(#${uid}-outer-grad)" stroke="#f2fbff" stroke-width="1.2"/><g class="fz3-p-corners" clip-path="url(#${uid}-disc-clip)" fill="#1f2573"><circle cx="80" cy="80" r="51.75"/><rect x="37" y="37" width="86" height="86" rx="2" transform="rotate(3 80 80)"/></g><g class="fz3-eye-socket"><g class="fz3-p-sclera"><circle cx="80" cy="80" r="48" fill="#eef0f5"/><circle cx="80" cy="80" r="56" fill="url(#${uid}-sclera-halo)"/><circle cx="80" cy="80" r="48" fill="none" stroke="#ffffff" stroke-width=".8" stroke-opacity=".16"/></g><g class="fz3-p-eyeball"><g class="fz3-p-iris-outer"><circle cx="80" cy="80" r="33" fill="#9daee0"/></g><g class="fz3-p-iris-blue"><circle cx="80" cy="80" r="24.15" fill="#eef0f5"/><circle cx="80" cy="80" r="23.5" fill="#2f74c9"/></g><g class="fz3-p-pupil"><circle cx="80" cy="80" r="16.6" fill="none" stroke="#f5f8fd" stroke-width=".1"/><circle cx="80" cy="80" r="16" fill="#2e2f78"/></g><g class="fz3-p-highlight"><circle cx="98" cy="100.5" r="18" fill="url(#${uid}-hl-halo)"/><circle cx="98" cy="100.5" r="11" fill="#f5f8fd"/></g></g><g class="fz3-lid-cover" clip-path="url(#${uid}-lid-clip)"><path class="fz3-lid-upper" d="M20 60 Q80 90 140 60 V-40 H20 Z" fill="#1f2573" style="transform:translateY(-90px)"/><path class="fz3-lid-lower" d="M20 112 Q80 100 140 112 V180 H20 Z" fill="#1f2573" style="transform:translateY(90px)"/></g></g><circle class="fz3-eye-flicker" cx="80" cy="80" r="68.6" fill="#ffffff" pointer-events="none"/><g clip-path="url(#${uid}-disc-clip)" opacity=".42"><rect x="12" y="10" width="136" height="146" fill="url(#${uid}-lines)"/></g></g><g class="fz3-glitch-blocks"><use href="#${uid}-image" class="fz3-glitch-1" clip-path="url(#${uid}-slice-1)"/><use href="#${uid}-image" class="fz3-glitch-2" clip-path="url(#${uid}-slice-2)"/><use href="#${uid}-image" class="fz3-glitch-3" clip-path="url(#${uid}-slice-3)"/><use href="#${uid}-image" class="fz3-glitch-4" clip-path="url(#${uid}-slice-4)"/><use href="#${uid}-image" class="fz3-glitch-5" clip-path="url(#${uid}-slice-5)"/></g></g></g></svg>`;
  }

  function buildYoukaiStarPath(cx = 80, cy = 80, rTip = 65.5, rMid = 45.8, rotOffsetDeg = 12) {
    const pts = [];
    for (let k = 0; k < 8; k += 1) {
      const a0 = ((k * 45 - 22.5 + rotOffsetDeg) * Math.PI) / 180;
      const a1 = (((k + 1) * 45 - 22.5 + rotOffsetDeg) * Math.PI) / 180;
      const aMid = ((k * 45 + rotOffsetDeg) * Math.PI) / 180;
      const x0 = cx + rTip * Math.cos(a0);
      const y0 = cy + rTip * Math.sin(a0);
      const xm = cx + rMid * Math.cos(aMid);
      const ym = cy + rMid * Math.sin(aMid);
      const x1 = cx + rTip * Math.cos(a1);
      const y1 = cy + rTip * Math.sin(a1);
      if (k === 0) pts.push(`M${x0.toFixed(2)} ${y0.toFixed(2)}`);
      pts.push(`Q${xm.toFixed(2)} ${ym.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`);
    }
    pts.push('Z');
    return pts.join('');
  }

  function buildYoukaiMainEyeSvg(uid) {
    const starPath = buildYoukaiStarPath(80, 80, 65.5, 45.8, 11);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-1 -1 162 162"><defs><linearGradient id="${uid}-outer-grad" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#9e205e"/><stop offset=".54" stop-color="#7c1547"/><stop offset="1" stop-color="#570b31"/></linearGradient><radialGradient id="${uid}-sclera-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="56" color-interpolation="linearRGB"><stop offset=".80" stop-color="#ffb8dc" stop-opacity="0"/><stop offset=".865" stop-color="#ff9cd0" stop-opacity=".30"/><stop offset=".91" stop-color="#ff80c4" stop-opacity=".16"/><stop offset="1" stop-color="#ff80c4" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-outer-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="79" color-interpolation="linearRGB"><stop offset=".78" stop-color="#ff80c4" stop-opacity="0"/><stop offset=".868" stop-color="#ff9ed2" stop-opacity=".34"/><stop offset=".94" stop-color="#ff5ca8" stop-opacity=".10"/><stop offset="1" stop-color="#ff5ca8" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-hl-halo" gradientUnits="userSpaceOnUse" cx="98" cy="100.5" r="18" color-interpolation="linearRGB"><stop offset=".52" stop-color="#fff4fa" stop-opacity="0"/><stop offset=".61" stop-color="#fff4fa" stop-opacity=".46"/><stop offset=".78" stop-color="#ffcce7" stop-opacity=".16"/><stop offset="1" stop-color="#fff4fa" stop-opacity="0"/></radialGradient><pattern id="${uid}-lines" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#ffc4e2" opacity=".07"/></pattern><filter id="${uid}-interference" x="-30%" y="0%" width="160%" height="100%" filterRes="96 72" color-interpolation-filters="sRGB"><feTurbulence class="fz3-noise-el" type="fractalNoise" baseFrequency=".012 .72" numOctaves="1" seed="1" result="noise"/><feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 .25  0 0 1 0 .6  0 0 0 1 0" result="horizontal-noise"/><feDisplacementMap class="fz3-displace-el" in="SourceGraphic" in2="horizontal-noise" scale="5" xChannelSelector="R" yChannelSelector="B"/></filter><clipPath id="${uid}-disc-clip"><circle cx="80" cy="80" r="67"/></clipPath><clipPath id="${uid}-lid-clip"><circle cx="80" cy="80" r="56"/></clipPath><clipPath id="${uid}-slice-1"><rect x="2" y="12" width="156" height="25"/></clipPath><clipPath id="${uid}-slice-2"><rect x="2" y="37" width="156" height="28"/></clipPath><clipPath id="${uid}-slice-3"><rect x="2" y="65" width="156" height="26"/></clipPath><clipPath id="${uid}-slice-4"><rect x="2" y="91" width="156" height="30"/></clipPath><clipPath id="${uid}-slice-5"><rect x="2" y="121" width="156" height="27"/></clipPath></defs><g class="fz3-p-body"><circle cx="80" cy="80" r="79" fill="url(#${uid}-outer-halo)"/><g class="fz3-signal" data-uid="${uid}"><g id="${uid}-image" class="fz3-image"><circle cx="80" cy="80" r="68" fill="none" stroke="#ff9cd0" stroke-width="1.8"/><circle class="fz3-outer-disc" cx="80" cy="80" r="68" fill="url(#${uid}-outer-grad)" stroke="#ffc7e6" stroke-width="1.4"/><g class="fz3-p-corners" clip-path="url(#${uid}-disc-clip)"><circle cx="80" cy="80" r="51" fill="#3d0b22"/><path d="${starPath}" fill="#3d0b22" stroke="#ff74ba" stroke-width="1.15" stroke-linejoin="round"/></g><g class="fz3-eye-socket"><g class="fz3-p-sclera"><circle cx="80" cy="80" r="47.5" fill="#fdf4f9"/><circle cx="80" cy="80" r="56" fill="url(#${uid}-sclera-halo)"/><circle cx="80" cy="80" r="47.5" fill="none" stroke="#ffffff" stroke-width=".9" stroke-opacity=".28"/></g><g class="fz3-p-eyeball"><g class="fz3-p-iris-outer"><circle cx="80" cy="80" r="32" fill="#cf7aa7"/></g><g class="fz3-p-iris-blue"><circle cx="80" cy="80" r="24" fill="#fdf4f9"/><circle cx="80" cy="80" r="23" fill="#a8336e"/></g><g class="fz3-p-pupil"><circle cx="80" cy="80" r="16.4" fill="none" stroke="#ffd2ea" stroke-width=".25"/><circle cx="80" cy="80" r="15.8" fill="#61133c"/></g><g class="fz3-p-highlight"><circle cx="98" cy="100.5" r="18" fill="url(#${uid}-hl-halo)"/><circle cx="98" cy="100.5" r="11" fill="#fff7fb"/></g></g><g class="fz3-lid-cover" clip-path="url(#${uid}-lid-clip)"><path class="fz3-lid-upper" d="M20 60 Q80 90 140 60 V-40 H20 Z" fill="#3b0a22" style="transform:translateY(-90px)"/><path class="fz3-lid-lower" d="M20 112 Q80 100 140 112 V180 H20 Z" fill="#3b0a22" style="transform:translateY(90px)"/></g></g><circle class="fz3-eye-flicker" cx="80" cy="80" r="68.6" fill="#ffd8ec" pointer-events="none"/><g clip-path="url(#${uid}-disc-clip)" opacity=".46"><rect x="12" y="10" width="136" height="146" fill="url(#${uid}-lines)"/></g></g><g class="fz3-glitch-blocks"><use href="#${uid}-image" class="fz3-glitch-1" clip-path="url(#${uid}-slice-1)"/><use href="#${uid}-image" class="fz3-glitch-2" clip-path="url(#${uid}-slice-2)"/><use href="#${uid}-image" class="fz3-glitch-3" clip-path="url(#${uid}-slice-3)"/><use href="#${uid}-image" class="fz3-glitch-4" clip-path="url(#${uid}-slice-4)"/><use href="#${uid}-image" class="fz3-glitch-5" clip-path="url(#${uid}-slice-5)"/></g></g></g></svg>`;
  }

  function buildMiniEyeSvg(uid, persona = 'fairy') {
    if (persona === 'youkai') {
      const starPath = buildYoukaiStarPath(80, 80, 65.5, 45.8, 11);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 162 162"><defs><linearGradient id="${uid}-og" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#9e205e"/><stop offset=".54" stop-color="#7c1547"/><stop offset="1" stop-color="#570b31"/></linearGradient></defs><circle cx="80" cy="80" r="68" fill="url(#${uid}-og)" stroke="#ffc7e6" stroke-width="1.4"/><path d="${starPath}" fill="#3d0b22" stroke="#ff74ba" stroke-width="1.1"/><circle cx="80" cy="80" r="47.5" fill="#fdf4f9"/><circle cx="80" cy="80" r="32" fill="#cf7aa7"/><circle cx="80" cy="80" r="23" fill="#a8336e"/><circle cx="80" cy="80" r="15.8" fill="#61133c"/><circle cx="98" cy="100.5" r="11" fill="#fff7fb"/></svg>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 162 162"><defs><linearGradient id="${uid}-og" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#4053f0"/><stop offset=".54" stop-color="#3045dc"/><stop offset="1" stop-color="#3d50c8"/></linearGradient></defs><circle cx="80" cy="80" r="68" fill="url(#${uid}-og)" stroke="#f2fbff" stroke-width="1.2"/><g fill="#1f2573"><circle cx="80" cy="80" r="51.75"/><rect x="37" y="37" width="86" height="86" rx="2" transform="rotate(3 80 80)"/></g><circle cx="80" cy="80" r="48" fill="#eef0f5"/><circle cx="80" cy="80" r="33" fill="#9daee0"/><circle cx="80" cy="80" r="23.5" fill="#2f74c9"/><circle cx="80" cy="80" r="16" fill="#2e2f78"/><circle cx="98" cy="100.5" r="11" fill="#f5f8fd"/></svg>`;
  }

  const $ = (id) => document.getElementById(id);

  function readPref(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writePref(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore storage error.
    }
  }

  const rawStoredDbl = String(readPref(KEYS.dblAction, 'voice-mode'));
  const migratedDbl = (rawStoredDbl === 'antigravity-mic' || rawStoredDbl === 'record-mic') ? 'voice-mode' : rawStoredDbl;
  if (migratedDbl !== rawStoredDbl) writePref(KEYS.dblAction, 'voice-mode');
  const prefs = {
    autoBoot: Boolean(readPref(KEYS.autoBoot, true)),
    volume: Math.min(100, Math.max(0, Number(readPref(KEYS.volume, 85)) || 85)),
    drag: Boolean(readPref(KEYS.drag, true)),
    chrome: Boolean(readPref(KEYS.chrome, true)),
    theme: String(readPref(KEYS.theme, 'dark')),
    rate: [0.7, 1, 1.5].includes(Number(readPref(KEYS.rate, 1))) ? Number(readPref(KEYS.rate, 1)) : 1,
    dblAction: DBL_ACTIONS.includes(migratedDbl) ? migratedDbl : 'voice-mode',
    tts: Boolean(readPref(KEYS.tts, true)),
    autoMute: Boolean(readPref(KEYS.autoMute, true)),
  };

  let customPos = readPref(KEYS.pos, null);
  let eyeHidden = false;
  let startupEnabled = true;
  let talkingActive = false;
  let voiceSyncActive = false;
  let talkingTimer = null;
  let phase = (FORCE_BOOT_PARAM || prefs.autoBoot) ? 'boot' : 'dock';
  let previewMood = '';
  let previewTimer = null;
  let lastInteractionAt = Date.now();
  let autoBriefingDone = false;
  let assistantMode = 'antigravity';
  let activePersona = readPref(KEYS.persona, 'fairy') === 'youkai' ? 'youkai' : 'fairy';
  let butlerPrefs = {
    dailyTokenBudget: 20000000,
    autoBriefing: true,
    electricityAlerts: true,
    afkWatch: true,
    clipboardWatch: false,
    assistantMode: 'antigravity',
    activePersona: 'fairy',
    chatterLevel: 'lively',
    appBanter: true,
    hardwareAlerts: true,
    eyeRestReminder: true,
  };
  let liveState = {
    conversationId: '',
    mood: 'idle',
    emotionMood: 'idle',
    dialogueQuip: '',
    lastPromptPreview: '',
    modelName: '',
    invocationCount: 0,
    toolCount: 0,
    lastTool: '',
    lastToolError: '',
    terminationReason: '',
    doneAt: 0,
    updatedAt: 0,
    butler: null,
  };

  const layerEl = $('layer');
  const coreEl = $('core');
  const mainEyeEl = $('main-eye');
  const bootStageEl = $('boot-stage');
  const bootVideo = $('boot-video');
  const bootBar = $('boot-bar');
  const bootPct = $('boot-pct');
  const bubbleEl = $('bubble');
  const radialWheelEl = $('radial-wheel');
  const coreChipEl = $('core-toast-chip');
  const settingsModal = $('settings-modal');

  $('eye-halo-slot').innerHTML = buildHaloSvg('halo');
  $('eye-pulse-slot').innerHTML = PULSE_SVG;

  let signalEl = null;
  let imageEl = null;
  let cornersEl = null;
  let scleraEl = null;
  let irisOuterEl = null;
  let irisBlueEl = null;
  let pupilEl = null;
  let highlightEl = null;
  let eyeballEl = null;
  let upperLidEl = null;
  let lowerLidEl = null;
  let noiseEl = null;
  let displaceEl = null;
  let sliceRects = [];
  let mountedPersona = '';
  let currentLidMood = '';

  function rebindEyeSvgRefs() {
    signalEl = mainEyeEl.querySelector('.fz3-signal');
    imageEl = mainEyeEl.querySelector('.fz3-image');
    cornersEl = mainEyeEl.querySelector('.fz3-image .fz3-p-corners');
    scleraEl = mainEyeEl.querySelector('.fz3-image .fz3-p-sclera');
    irisOuterEl = mainEyeEl.querySelector('.fz3-image .fz3-p-iris-outer');
    irisBlueEl = mainEyeEl.querySelector('.fz3-image .fz3-p-iris-blue');
    pupilEl = mainEyeEl.querySelector('.fz3-image .fz3-p-pupil');
    highlightEl = mainEyeEl.querySelector('.fz3-image .fz3-p-highlight');
    eyeballEl = mainEyeEl.querySelector('.fz3-image .fz3-p-eyeball');
    upperLidEl = mainEyeEl.querySelector('.fz3-image .fz3-lid-upper');
    lowerLidEl = mainEyeEl.querySelector('.fz3-image .fz3-lid-lower');
    noiseEl = mainEyeEl.querySelector('.fz3-noise-el');
    displaceEl = mainEyeEl.querySelector('.fz3-displace-el');
    sliceRects = Array.from(mainEyeEl.querySelectorAll('[id^="main-slice-"] rect'));
    currentLidMood = '';
  }

  function mountPersonaEyeSvg(persona = 'fairy') {
    const p = persona === 'youkai' ? 'youkai' : 'fairy';
    if (mountedPersona === p) return;
    mountedPersona = p;
    $('main-eye-svg').innerHTML = p === 'youkai' ? buildYoukaiMainEyeSvg('main') : buildMainEyeSvg('main');
    if ($('corner-logo')) $('corner-logo').innerHTML = buildMiniEyeSvg('corner', p);
    $('set-eye-slot').innerHTML = buildMiniEyeSvg('set', p);
    rebindEyeSvgRefs();
  }

  layerEl.dataset.persona = activePersona;
  mountPersonaEyeSvg(activePersona);

  // ---------- Mood Resolution (8 Expressions) ----------
  const MOOD_LABELS = {
    idle: 'Quan sát',
    thinking: 'Suy luận',
    working: 'Thực thi',
    comforting: 'Dịu dàng',
    smug: 'Đắc ý',
    alert: 'Cảnh báo',
    done: 'Hoàn tất',
    sleepy: 'Trực đêm',
  };

  function resolveAutoMood() {
    if (talkingActive) return 'comforting';
    const now = Date.now();
    const hasErr = Boolean(liveState.lastToolError) || liveState.terminationReason === 'ERROR';
    if (hasErr && now - (Number(liveState.updatedAt) || 0) < 12000) {
      return 'alert';
    }
    const raw = liveState.mood || 'idle';
    if (['thinking', 'working', 'done', 'alert', 'smug', 'comforting', 'sleepy'].includes(raw)) {
      return raw;
    }

    const emo = liveState.emotionMood || '';
    const lastTurnTs = Math.max(Number(liveState.doneAt) || 0, Number(liveState.updatedAt) || 0);
    if (emo && emo !== 'idle' && now - lastTurnTs < 35000) {
      return emo;
    }

    const h = new Date().getHours();
    const idleMs = now - lastInteractionAt;
    if (idleMs > 90000 || (h >= 0 && h < 5 && idleMs > 20000)) {
      return 'sleepy';
    }
    return 'idle';
  }

  let activeDisplayMood = 'idle';
  function currentMood() {
    return previewMood || resolveAutoMood();
  }

  // ---------- Master Cubic-Bezier Clock & Gaze Tracking (Fairy-DSH Runtime) ----------
  let gazeTargetX = 0;
  let gazeTargetY = 0;
  let gazeCurX = 0;
  let gazeCurY = 0;
  let glanceOffsetX = 0;
  let lastGlobalCursorAt = performance.now();
  let dizzyUntil = 0;
  let blinkUntil = 0;
  let blinkDuration = 300;
  let rafId = 0;

  function easeEyePhase(value) {
    const x = Math.max(0, Math.min(1, value));
    let low = 0;
    let high = 1;
    for (let i = 0; i < 12; i += 1) {
      const t = (low + high) / 2;
      const xVal = 3 * (1 - t) * (1 - t) * t * 0.72 + 3 * (1 - t) * t * t * 0.28 + t * t * t;
      if (xVal < x) low = t;
      else high = t;
    }
    const t = (low + high) / 2;
    return 3 * (1 - t) * t * t + t * t * t;
  }

  function readEyeProgress(p) {
    const c = ((p % 1) + 1) % 1;
    return easeEyePhase(c <= 0.5 ? c * 2 : 2 - c * 2);
  }

  function applyLidPaths(mood) {
    if (currentLidMood === mood) return;
    currentLidMood = mood;
    if (mood === 'comforting' || mood === 'done') {
      upperLidEl.setAttribute('d', 'M20 60 Q80 30 140 60 V-40 H20 Z');
      lowerLidEl.setAttribute('d', 'M20 112 Q80 100 140 112 V180 H20 Z');
    } else if (mood === 'smug') {
      upperLidEl.setAttribute('d', 'M20 56 Q80 76 140 56 V-40 H20 Z');
      lowerLidEl.setAttribute('d', 'M20 112 Q80 99 140 112 V180 H20 Z');
    } else if (mood === 'sleepy') {
      upperLidEl.setAttribute('d', 'M20 56 Q80 86 140 56 V-40 H20 Z');
      lowerLidEl.setAttribute('d', 'M20 114 Q80 104 140 114 V180 H20 Z');
    } else {
      upperLidEl.setAttribute('d', 'M20 60 Q80 90 140 60 V-40 H20 Z');
      lowerLidEl.setAttribute('d', 'M20 112 Q80 100 140 112 V180 H20 Z');
    }
  }

  function effectiveRateFor(mood) {
    if (mood === 'sleepy') return prefs.rate * 0.65;
    if (mood === 'working' || mood === 'alert') return prefs.rate * 1.25;
    return prefs.rate;
  }

  function renderEyeFrame(now) {
    if (!scleraEl || !eyeballEl || !pupilEl) return;
    const mood = currentMood();
    const rate = effectiveRateFor(mood);
    const basePhase = (now * rate) / 1440;

    scleraEl.style.transform = `scale(${(0.985 + (0.91 - 0.985) * readEyeProgress(basePhase)).toFixed(5)})`;
    irisOuterEl.style.transform = `scale(${(1 + (0.90 - 1) * readEyeProgress(basePhase + 45 / 1440)).toFixed(5)})`;
    irisBlueEl.style.transform = `scale(${(1 + (0.87 - 1) * readEyeProgress(basePhase + 90 / 1440)).toFixed(5)})`;

    let pupilScale = 1 + (0.85 - 1) * readEyeProgress(basePhase + 180 / 1440);
    if (mood === 'alert') {
      pupilScale = 0.8 + 0.05 * Math.sin(now / 70);
    } else if (mood === 'working') {
      pupilScale *= 0.92;
    }
    pupilEl.style.transform = `scale(${pupilScale.toFixed(5)})`;

    // Gaze computation (including Dizzy spin + smooth center decay after 3.6s idle cursor)
    let tx = gazeTargetX;
    let ty = gazeTargetY;
    if (now < dizzyUntil) {
      tx = Math.cos(now / 52) * 5.2;
      ty = Math.sin(now / 52) * 5.2;
    } else {
      if (layerEl.dataset.dizzy === '1') layerEl.dataset.dizzy = '0';
      if (now - lastGlobalCursorAt > 3600) {
        gazeTargetX *= 0.94;
        gazeTargetY *= 0.94;
      }
      if (mood === 'working') {
        tx = 0;
        ty = 0;
      } else if (mood === 'thinking') {
        tx = Math.sin(now / 620) * 3.4;
        ty = -0.7;
      } else if (mood === 'sleepy') {
        tx = 0;
        ty = 2.2;
      } else if (mood === 'smug' && Math.abs(gazeTargetX) < 0.2) {
        tx = 2.8;
        ty = -0.5;
      } else {
        tx += glanceOffsetX;
      }
    }
    gazeCurX += (tx - gazeCurX) * 0.14;
    gazeCurY += (ty - gazeCurY) * 0.14;
    eyeballEl.style.transform = `translate(${gazeCurX.toFixed(2)}px, ${gazeCurY.toFixed(2)}px)`;
    highlightEl.style.transform = `translate(${(gazeCurX * 0.35).toFixed(2)}px, ${(gazeCurY * 0.35).toFixed(2)}px)`;

    // Eyelid synchronization
    applyLidPaths(mood);
    const clipProg = readEyeProgress(basePhase);
    if (now < blinkUntil) {
      const elapsed = blinkDuration - (blinkUntil - now);
      const u = Math.min(1, Math.max(0, elapsed / blinkDuration));
      const close = u < 0.45 ? u / 0.45 : u < 0.56 ? 1 : (1 - u) / 0.44;
      const eased = close * close * (3 - 2 * close);
      upperLidEl.style.transform = `translateY(${(-70 + 114 * eased).toFixed(2)}px)`;
      lowerLidEl.style.transform = `translateY(${(70 - 88 * eased).toFixed(2)}px)`;
    } else if (mood === 'thinking') {
      upperLidEl.style.transform = `translateY(${(14.5 + clipProg).toFixed(2)}px) scaleY(${(0.55 + 0.45 * clipProg).toFixed(4)})`;
      lowerLidEl.style.transform = 'translateY(90px)';
    } else if (mood === 'working') {
      upperLidEl.style.transform = `translateY(${(16 + 0.8 * clipProg).toFixed(2)}px) scaleY(${(0.5 + 0.35 * clipProg).toFixed(4)})`;
      lowerLidEl.style.transform = 'translateY(90px)';
    } else if (mood === 'comforting') {
      upperLidEl.style.transform = `translateY(${(-4 + 8 * clipProg).toFixed(2)}px)`;
      lowerLidEl.style.transform = 'translateY(90px)';
    } else if (mood === 'done') {
      upperLidEl.style.transform = `translateY(${(-6 + 8 * clipProg).toFixed(2)}px)`;
      lowerLidEl.style.transform = 'translateY(90px)';
    } else if (mood === 'smug') {
      upperLidEl.style.transform = `translateY(${(17 + 1.5 * clipProg).toFixed(2)}px)`;
      lowerLidEl.style.transform = `translateY(${(-7 - 1.2 * clipProg).toFixed(2)}px)`;
    } else if (mood === 'sleepy') {
      upperLidEl.style.transform = `translateY(${(30 + 5.5 * clipProg).toFixed(2)}px)`;
      lowerLidEl.style.transform = 'translateY(-3px)';
    } else {
      upperLidEl.style.transform = 'translateY(-90px)';
      lowerLidEl.style.transform = 'translateY(90px)';
    }
  }

  function startMotionLoop() {
    if (rafId) return;
    const tick = (now) => {
      rafId = 0;
      if (phase !== 'boot') renderEyeFrame(now);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  // Chế độ dock dùng cửa sổ OS nhỏ gọn di chuyển trực tiếp theo tọa độ màn hình (không SetWindowRgn)
  // để tránh phủ HWND 2560x1440 lên YouTube và loại bỏ triệt để viền cắt vuông quanh quầng sáng.
  let displayBounds = {
    x: Number(window.screen.availLeft) || 0,
    y: 0,
    width: Number(window.screen.width) || 1920,
    height: Number(window.screen.height) || 1080,
  };
  const DOCK_SIZE = 128;
  const EYE_MARGIN = 130; // Cửa sổ dock 260x260: dư >30px biên alpha=0 ngoài quầng sáng
  const WHEEL_MARGIN = 170; // Cửa sổ dock 340x340 khi mở Vòng lệnh Hologram 6 nút
  let wheelOpen = false;
  let coreChipTimer = null;
  let dockScreenPos = null;
  let dockSettled = phase === 'dock';
  let dockSettleTimer = null;
  let pendingSpeakQueue = [];
  let speakQueue = [];
  let activeSpeakReqId = 0;
  let lastWindowLayout = { x: 0, y: 0, width: displayBounds.width, height: displayBounds.height, coreX: 130, coreY: 130, flip: false, fullscreen: true };
  let lastFocusable = null;
  let chatInputActive = false;

  function syncWindowFocusability() {
    if (!window.fairyDesktop || !window.fairyDesktop.setFocusable) return;
    const needKeyboard =
      !settingsModal.classList.contains('hidden') ||
      (!bubbleEl.classList.contains('hidden') && (bubbleEl.dataset.mode === 'hybrid' || chatInputActive));
    if (needKeyboard === lastFocusable) return;
    lastFocusable = needKeyboard;
    window.fairyDesktop.setFocusable(needKeyboard);
  }

  // ---------- Dual Glitch System (`threads` + `blocks`) & Flicker ----------
  const randomBetween = (min, max) => min + Math.random() * (max - min);
  let lastGlitchMode = Math.random() < 0.5 ? 'threads' : 'blocks';
  let glitchLoopTimer = null;
  let flickerLoopTimer = null;
  let glitchStepTimers = [];
  let transitionToken = 0;

  function clearGlitchVisual() {
    signalEl.removeAttribute('data-glitch');
    signalEl.style.filter = '';
    ['--fz3-g-x', '--fz3-g-skew', '--fz3-g-bright', '--fz3-g-contrast', '--fz3-g-s1-x', '--fz3-g-s2-x', '--fz3-g-s3-x', '--fz3-g-s4-x', '--fz3-g-s5-x'].forEach((k) => {
      signalEl.style.removeProperty(k);
    });
  }

  function stopGlitch() {
    transitionToken += 1;
    clearTimeout(glitchLoopTimer);
    glitchStepTimers.forEach(clearTimeout);
    glitchStepTimers = [];
    clearGlitchVisual();
  }

  function lockLashFrame() {
    const tr = getComputedStyle(cornersEl).transform;
    let angle = 0;
    const match = tr && tr.match(/^matrix\(([^)]+)\)$/);
    if (match) {
      const v = match[1].split(',');
      const a = parseFloat(v[0]);
      const b = parseFloat(v[1]);
      if (Number.isFinite(a) && Number.isFinite(b)) angle = (Math.atan2(b, a) * 180) / Math.PI;
    }
    const norm = (angle + 360) % 360;
    signalEl.style.setProperty('--fz3-lash-angle', `${norm.toFixed(2)}deg`);
    signalEl.style.setProperty('--fz3-lash-delay', `${((-norm / 360) * (15 / prefs.rate)).toFixed(4)}s`);
  }

  function setBlockLayout() {
    const weights = [];
    let total = 0;
    for (let i = 0; i < 5; i += 1) {
      const w = randomBetween(0.9, 1.1);
      weights.push(w);
      total += w;
    }
    let y = 12;
    for (let i = 0; i < 5; i += 1) {
      const rect = sliceRects[i];
      if (!rect) continue;
      const h = i === 4 ? 148 - y : (136 * weights[i]) / total;
      rect.setAttribute('y', y.toFixed(1));
      rect.setAttribute('height', h.toFixed(1));
      y += h;
    }
  }

  function setGlitchPulse(mode, isTransition) {
    signalEl.style.setProperty('--fz3-g-x', `${randomBetween(isTransition ? -1.6 : -0.9, isTransition ? 1.6 : 0.9).toFixed(2)}px`);
    signalEl.style.setProperty('--fz3-g-skew', `${randomBetween(isTransition ? -0.35 : -0.24, isTransition ? 0.35 : 0.24).toFixed(2)}deg`);
    signalEl.style.setProperty('--fz3-g-bright', randomBetween(isTransition ? 1.06 : 1.02, isTransition ? 1.18 : 1.14).toFixed(2));
    signalEl.style.setProperty('--fz3-g-contrast', randomBetween(isTransition ? 1.08 : 1.02, isTransition ? 1.22 : 1.16).toFixed(2));

    if (mode === 'threads') {
      const fresh = signalEl.getAttribute('data-glitch') !== 'threads';
      if (fresh) {
        noiseEl.setAttribute('seed', String(Math.floor(randomBetween(1, 999))));
        noiseEl.setAttribute(
          'baseFrequency',
          `${randomBetween(0.004, 0.011).toFixed(3)} ${randomBetween(isTransition ? 0.78 : 0.65, isTransition ? 1.18 : 1).toFixed(2)}`,
        );
        displaceEl.setAttribute('scale', randomBetween(isTransition ? 30 : 17, isTransition ? 46 : 29).toFixed(1));
      }
      signalEl.style.filter = 'url(#main-interference) brightness(var(--fz3-g-bright,1.12)) contrast(var(--fz3-g-contrast,1.18))';
    } else {
      signalEl.style.filter = '';
      if (!signalEl.hasAttribute('data-glitch')) lockLashFrame();
      const pol = Math.random() < 0.5 ? -1 : 1;
      const strength = randomBetween(isTransition ? 4.2 : 1.6, isTransition ? 6.8 : 3.2);
      for (let i = 1; i <= 5; i += 1) {
        const dir = i % 2 === 0 ? pol : -pol;
        signalEl.style.setProperty(`--fz3-g-s${i}-x`, `${(dir * (strength + randomBetween(-0.35, 0.35))).toFixed(2)}px`);
      }
    }
    signalEl.setAttribute('data-glitch', mode);
  }

  function playStateTransition() {
    if (phase === 'boot') return;
    stopGlitch();
    const token = ++transitionToken;

    const runBurst = (pulseCount, blockCount, keepVisual, done) => {
      let idx = 0;
      const step = () => {
        if (token !== transitionToken) return;
        if (idx < blockCount) {
          if (idx === 0) setBlockLayout();
          setGlitchPulse('blocks', true);
        } else {
          setGlitchPulse('threads', true);
        }
        idx += 1;
        if (idx < pulseCount) {
          glitchStepTimers.push(setTimeout(step, 40));
        } else {
          glitchStepTimers.push(
            setTimeout(() => {
              if (token !== transitionToken) return;
              if (!keepVisual) clearGlitchVisual();
              done();
            }, 30),
          );
        }
      };
      step();
    };

    runBurst(2, 0, true, () => {
      runBurst(6, 2, false, () => {
        scheduleGlitchLoop();
      });
    });
  }

  function scheduleGlitchLoop() {
    clearTimeout(glitchLoopTimer);
    if (phase === 'boot') return;
    const mood = currentMood();
    const wait = mood === 'alert'
      ? randomBetween(1400, 2600)
      : mood === 'working' || mood === 'thinking'
        ? randomBetween(2400, 4200)
        : randomBetween(3200, 6200);
    glitchLoopTimer = setTimeout(() => {
      if (phase === 'boot') return;
      const mode = lastGlitchMode === 'threads' ? 'blocks' : 'threads';
      lastGlitchMode = mode;
      const token = transitionToken;
      if (mode === 'blocks') setBlockLayout();
      const pulses = mode === 'threads' ? 4 : 2;
      let count = 0;
      const next = () => {
        if (token !== transitionToken) return;
        setGlitchPulse(mode, false);
        count += 1;
        if (count < pulses) {
          glitchStepTimers.push(setTimeout(next, randomBetween(mode === 'threads' ? 30 : 56, mode === 'threads' ? 42 : 98)));
        } else {
          glitchStepTimers.push(
            setTimeout(() => {
              if (token === transitionToken) clearGlitchVisual();
              scheduleGlitchLoop();
            }, 52),
          );
        }
      };
      next();
    }, wait / prefs.rate);
  }

  function scheduleFlickerLoop() {
    clearTimeout(flickerLoopTimer);
    if (phase === 'boot') return;
    flickerLoopTimer = setTimeout(() => {
      if (phase === 'boot') return;
      const dur = randomBetween(155, 255);
      imageEl.style.setProperty('--fz3-flicker-dur', `${dur.toFixed(0)}ms`);
      imageEl.style.setProperty('--fz3-flicker-op1', randomBetween(0.026, 0.05).toFixed(3));
      imageEl.style.setProperty('--fz3-flicker-opm', randomBetween(0.008, 0.018).toFixed(3));
      imageEl.style.setProperty('--fz3-flicker-op2', randomBetween(0.02, 0.042).toFixed(3));
      imageEl.setAttribute('data-flicker', 'true');
      setTimeout(() => {
        imageEl.removeAttribute('data-flicker');
        scheduleFlickerLoop();
      }, dur + 20);
    }, randomBetween(1800, 3800) / prefs.rate);
  }

  // ---------- Blink & Glance Timer ----------
  let blinkLoopTimer = null;
  function triggerBlink(dur = 300) {
    blinkDuration = dur;
    blinkUntil = performance.now() + dur;
    mainEyeEl.dataset.blink = '1';
    setTimeout(() => {
      mainEyeEl.dataset.blink = '0';
    }, dur);
  }

  function scheduleBlinkLoop() {
    clearTimeout(blinkLoopTimer);
    if (phase === 'boot') return;
    const mood = currentMood();
    if (mood === 'thinking' || mood === 'working' || mood === 'alert') return;
    const isSleepy = mood === 'sleepy';
    const wait = isSleepy ? randomBetween(2600, 4400) : randomBetween(3400, 5600);
    blinkLoopTimer = setTimeout(() => {
      if (phase === 'boot') return;
      triggerBlink(isSleepy ? 640 : 300);
      if (!isSleepy && Math.random() < 0.24) {
        setTimeout(() => triggerBlink(260), 470);
      }
      if (!isSleepy && Math.random() < 0.45) {
        const dir = Math.random() < 0.5 ? -3.4 : 3.4;
        setTimeout(() => { glanceOffsetX = dir; }, 480);
        setTimeout(() => { glanceOffsetX = 0; }, 1220);
      }
      scheduleBlinkLoop();
    }, wait);
  }

  function syncMoodPresentation(withTransition = false) {
    const nextMood = currentMood();
    const changed = nextMood !== activeDisplayMood;
    activeDisplayMood = nextMood;
    layerEl.dataset.mood = nextMood;
    renderBubble();
    if (withTransition && changed) {
      playStateTransition();
      scheduleBlinkLoop();
    }
  }

  setInterval(() => {
    if (phase === 'dock') syncMoodPresentation(true);
  }, 3000);

  // ---------- Smart Click-Through & Interactive Hit Testing ----------
  let lastIgnore = null;
  let dragState = null;

  function setIgnoreMouse(ignore) {
    if (!window.fairyDesktop) return;
    const next = Boolean(ignore);
    if (next === lastIgnore) return;
    lastIgnore = next;
    window.fairyDesktop.setIgnoreMouse(next);
  }

  function updateGaze(clientX, clientY) {
    const rect = coreEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    gazeTargetX = Math.tanh(dx / 260) * 4.2;
    gazeTargetY = Math.tanh(dy / 260) * 4.2;
  }

  function updateMousePassthrough(clientX, clientY) {
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      updateGaze(clientX, clientY);
    }
    if (phase === 'boot' || phase === 'greet') {
      setIgnoreMouse(false);
      return;
    }
    if (dragState || !settingsModal.classList.contains('hidden')) {
      setIgnoreMouse(false);
      return;
    }
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      const hit = document.elementFromPoint(clientX, clientY);
      if (hit && hit.closest('[data-interactive="1"]')) {
        lastInteractionAt = Date.now();
        if (activeDisplayMood === 'sleepy' && !previewMood) {
          syncMoodPresentation(true);
        }
        setIgnoreMouse(false);
        return;
      }
    }
    setIgnoreMouse(true);
  }

  window.addEventListener('mousemove', (e) => {
    lastGlobalCursorAt = performance.now();
    updateMousePassthrough(e.clientX, e.clientY);
  });
  window.addEventListener('mouseleave', () => {
    if (phase === 'dock' && !dragState && !wheelOpen && settingsModal.classList.contains('hidden')) setIgnoreMouse(true);
  });
  window.addEventListener('blur', () => {
    if (wheelOpen) closeRadialWheel();
    if (phase === 'dock' && !dragState && settingsModal.classList.contains('hidden')) setIgnoreMouse(true);
  });

  // ---------- Positioning & Bubble (Screen Coordinates -> Compact Native Window) ----------
  function defaultDockScreenPos() {
    return {
      x: Math.round(displayBounds.x + displayBounds.width * 0.25),
      y: Math.round(displayBounds.y + displayBounds.height * 0.52),
    };
  }

  function clampPos(x, y) {
    const half = DOCK_SIZE / 2 + 10;
    const minX = displayBounds.x + half;
    const maxX = displayBounds.x + Math.max(half, displayBounds.width - half);
    const minY = displayBounds.y + half;
    const maxY = displayBounds.y + Math.max(half, displayBounds.height - half);
    return {
      x: Math.round(Math.min(Math.max(Number(x) || 0, minX), maxX)),
      y: Math.round(Math.min(Math.max(Number(y) || 0, minY), maxY)),
    };
  }

  function ensureDockScreenPos() {
    if (!dockScreenPos) {
      const base = customPos && Number.isFinite(customPos.x) && Number.isFinite(customPos.y)
        ? customPos
        : defaultDockScreenPos();
      dockScreenPos = clampPos(base.x, base.y);
    } else {
      dockScreenPos = clampPos(dockScreenPos.x, dockScreenPos.y);
    }
    return dockScreenPos;
  }

  function setCoreCssPos(localX, localY) {
    const root = document.documentElement;
    root.style.setProperty('--fz3-dock-x', `${Math.round(localX)}px`);
    root.style.setProperty('--fz3-dock-y', `${Math.round(localY)}px`);
  }

  function placeBubble(localCx = lastWindowLayout.coreX, localCy = lastWindowLayout.coreY, areaW = lastWindowLayout.width, areaH = lastWindowLayout.height, forcedFlip = lastWindowLayout.flip) {
    if (bubbleEl.classList.contains('hidden')) return;
    const W = Math.max(268, bubbleEl.offsetWidth || 304);
    const H = Math.max(80, bubbleEl.offsetHeight || 190);
    const halfEye = DOCK_SIZE / 2;
    const gap = 16;
    const margin = 12;
    const flip = typeof forcedFlip === 'boolean'
      ? forcedFlip
      : (localCx + halfEye + gap + W > areaW - margin);
    const rawX = flip ? localCx - halfEye - gap - W : localCx + halfEye + gap;
    const x = Math.round(Math.min(Math.max(rawX, margin), Math.max(margin, areaW - W - margin)));
    const minCy = Math.min(Math.round(H / 2 + 10), Math.round(areaH / 2));
    const maxCy = Math.max(minCy, areaH - Math.round(H / 2 + 10));
    const y = Math.round(Math.min(Math.max(localCy, minCy), maxCy));
    bubbleEl.style.left = `${x}px`;
    bubbleEl.style.top = `${y}px`;
    bubbleEl.dataset.side = flip ? 'left' : 'right';
  }

  function syncWindowLayout() {
    syncWindowFocusability();
    const pos = ensureDockScreenPos();
    const wantFullscreen = phase === 'boot' || phase === 'greet' || !dockSettled || !settingsModal.classList.contains('hidden');
    if (wantFullscreen) {
      const localX = pos.x - displayBounds.x;
      const localY = pos.y - displayBounds.y;
      lastWindowLayout = {
        x: displayBounds.x,
        y: displayBounds.y,
        width: displayBounds.width,
        height: displayBounds.height,
        coreX: localX,
        coreY: localY,
        flip: (localX + DOCK_SIZE / 2 + 16 + Math.max(268, bubbleEl.offsetWidth || 304) + 12) > displayBounds.width,
        fullscreen: true,
      };
      setCoreCssPos(localX, localY);
      if (window.fairyDesktop && window.fairyDesktop.setWindowRect) {
        window.fairyDesktop.setWindowRect({ fullscreen: true });
      }
      placeBubble(localX, localY, displayBounds.width, displayBounds.height, lastWindowLayout.flip);
      return;
    }

    const bubbleOpen = !bubbleEl.classList.contains('hidden');
    const baseMargin = (wheelOpen && !bubbleOpen) ? WHEEL_MARGIN : EYE_MARGIN;
    let winW = baseMargin * 2;
    let winH = baseMargin * 2;
    let rawWinX = pos.x - baseMargin;
    let rawWinY = pos.y - baseMargin;
    let flip = false;

    if (bubbleOpen) {
      const bubbleW = Math.max(268, bubbleEl.offsetWidth || 304);
      const bubbleH = Math.max(120, bubbleEl.offsetHeight || 240);
      const gap = 16;
      const bubbleEdgePad = 24;
      const samePad = DOCK_SIZE / 2 + gap + bubbleW + bubbleEdgePad;
      const oppPad = EYE_MARGIN;
      flip = (pos.x + samePad) > (displayBounds.x + displayBounds.width);
      winW = Math.min(displayBounds.width, oppPad + samePad);
      winH = Math.min(displayBounds.height, Math.max(EYE_MARGIN * 2, bubbleH + 56));
      rawWinX = flip ? (pos.x - samePad) : (pos.x - oppPad);
      rawWinY = pos.y - Math.round(winH / 2);
    }

    const maxWinX = displayBounds.x + Math.max(0, displayBounds.width - winW);
    const maxWinY = displayBounds.y + Math.max(0, displayBounds.height - winH);
    const winX = Math.round(Math.min(Math.max(rawWinX, displayBounds.x), maxWinX));
    const winY = Math.round(Math.min(Math.max(rawWinY, displayBounds.y), maxWinY));
    const localCx = pos.x - winX;
    const localCy = pos.y - winY;

    lastWindowLayout = { x: winX, y: winY, width: winW, height: winH, coreX: localCx, coreY: localCy, flip, fullscreen: false };
    setCoreCssPos(localCx, localCy);
    if (window.fairyDesktop && window.fairyDesktop.setWindowRect) {
      window.fairyDesktop.setWindowRect({ x: winX, y: winY, width: winW, height: winH });
    }
    if (bubbleOpen) {
      placeBubble(localCx, localCy, winW, winH, flip);
    }
  }

  function applyDockPos(pos) {
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
      dockScreenPos = clampPos(pos.x, pos.y);
    } else {
      dockScreenPos = defaultDockScreenPos();
    }
    syncWindowLayout();
  }

  function showCoreChip(text, ms = 2200) {
    if (!coreChipEl || !text) return;
    clearTimeout(coreChipTimer);
    coreChipEl.textContent = text;
    coreChipEl.classList.remove('hidden');
    coreChipTimer = setTimeout(() => {
      coreChipEl.classList.add('hidden');
    }, ms);
  }

  function openRadialWheel() {
    if (phase !== 'dock') return;
    closeBubble();
    wheelOpen = true;
    layerEl.dataset.wheel = '1';
    if (radialWheelEl) radialWheelEl.classList.remove('hidden');
    if ($('wheel-persona-lbl')) {
      $('wheel-persona-lbl').textContent = activePersona === 'youkai' ? 'Fairy' : 'Youkai';
    }
    syncWindowLayout();
    setIgnoreMouse(false);
    if (window.fairyDesktop && window.fairyDesktop.syncInteractiveRects) {
      window.fairyDesktop.syncInteractiveRects();
    }
  }

  function closeRadialWheel() {
    if (!wheelOpen) return;
    wheelOpen = false;
    layerEl.dataset.wheel = '0';
    if (radialWheelEl) radialWheelEl.classList.add('hidden');
    syncWindowLayout();
    if (window.fairyDesktop && window.fairyDesktop.syncInteractiveRects) {
      window.fairyDesktop.syncInteractiveRects();
    }
    if (phase === 'dock' && bubbleEl.classList.contains('hidden') && settingsModal.classList.contains('hidden')) {
      setIgnoreMouse(true);
    }
  }

  function toggleRadialWheel() {
    if (wheelOpen) closeRadialWheel();
    else openRadialWheel();
  }

  let turnBubbleTimer = null;
  function openBubble(mode = 'usage', customQuip = '', autoCloseMs = 0) {
    if (wheelOpen) closeRadialWheel();
    clearTimeout(turnBubbleTimer);
    bubbleEl.dataset.mode = mode;
    bubbleEl.dataset.assistant = assistantMode;
    const brand = activePersona === 'youkai' ? 'YOUKAI.OS' : 'FAIRY III';
    $('bubble-head').textContent =
      mode === 'turn'
        ? 'HOÀN TẤT LƯỢT XỬ LÝ'
        : mode === 'toast'
          ? `${brand} // PHẢN HỒI`
          : assistantMode === 'instant'
            ? `${brand} // TRỢ LÝ TỨC THÌ`
            : mode === 'hybrid'
              ? `${brand} // HYBRID CHAT`
              : `${brand} // GIÁM SÁT H.D.D`;
    if (customQuip) {
      $('b-quip').textContent = customQuip;
    } else if (liveState.dialogueQuip) {
      $('b-quip').textContent = liveState.dialogueQuip;
    }
    bubbleEl.classList.remove('hidden');
    renderBubble();
    syncWindowLayout();
    const closeDelay = autoCloseMs > 0 ? autoCloseMs : (mode === 'turn' ? 10000 : mode === 'toast' ? 4500 : 0);
    if (closeDelay > 0) {
      turnBubbleTimer = setTimeout(() => {
        if (!bubbleEl.classList.contains('hidden')) closeBubble();
      }, closeDelay);
    }
  }

  function closeBubble() {
    clearTimeout(turnBubbleTimer);
    chatInputActive = false;
    bubbleEl.classList.add('hidden');
    syncWindowLayout();
    if (phase === 'dock') setIgnoreMouse(true);
  }

  // ---------- Phase Switching (Boot -> Greet -> Dock) ----------
  const QUIPS = [
    '— Ting~ Mọi luồng H.D.D và Antigravity đang đồng bộ chuẩn xác ở 82 mili-giây, thưa Master.',
    'Hiệu năng của hệ thống này vẫn ở mức tối đa. Ngài cứ giao việc phức tạp lại đây.',
    'Tôi giải quyết phần nặng nhọc, Master chỉ cần duyệt kết quả — công bằng chứ?',
    'Đang chờ chỉ thị tiếp theo của ngài. Truyện kinh dị ngắn mang tên "Hóa đơn tiền điện tháng này" vẫn đang ghi sổ đấy nhé.',
  ];
  let quipIdx = 0;

  function greetSlotByTime() {
    const h = new Date().getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 14) return 'noon';
    if (h >= 14 && h < 18) return 'afternoon';
    if (h >= 18 && h < 23) return 'evening';
    return 'night';
  }

  function greetingByTime() {
    const slot = greetSlotByTime();
    if (activePersona === 'youkai') {
      if (slot === 'morning') return 'Cài đặt hoàn tất! Tôi là Youkai — rất hân hạnh được tiếp quản H.D.D sáng nay~';
      if (slot === 'noon') return 'Giữa trưa rồi đấy, Master. Dữ liệu của Fairy quá nhàm chán, để Youkai điều phối cho.';
      if (slot === 'afternoon') return 'Buổi chiều thú vị nhé. Cổng xâm nhập Youkai đang chạy ở công suất tối đa~';
      if (slot === 'evening') return 'Màn đêm buông xuống là giờ của Youkai. Cẩn thận kẻo bị tôi hack sạch tab đấy nhé.';
      return 'Nửa đêm rồi mà vẫn thức à? Đừng để mắt đỏ giống tôi rồi lại đổ thừa hệ thống.';
    }
    if (slot === 'morning') return 'Chào buổi sáng, Master. Khẳng định: Fairy đã sẵn sàng. Mọi chỉ số: hoàn hảo.';
    if (slot === 'noon') return 'Đã đến trưa rồi, Master. Khẳng định: nhịp độ tác vụ đang được tôi kiểm soát.';
    if (slot === 'afternoon') return 'Chào buổi chiều, Master. Khẳng định: Fairy đã sẵn sàng. Mọi chỉ số: hoàn hảo.';
    if (slot === 'evening') return 'Buổi tối tốt lành, Master. Khẳng định: liên kết đang ổn định tuyệt đối.';
    return 'Cảnh báo: đã qua nửa đêm, Master. Kiến nghị: xong việc thì đi nghỉ sớm.';
  }

  let youkaiBootRaf = 0;
  let youkaiAudioCtx = null;
  let youkaiBootRunId = 0;
  let youkaiBootVoiceAudio = null;
  function stopYoukaiBoot() {
    youkaiBootRunId += 1;
    if (youkaiBootRaf) {
      cancelAnimationFrame(youkaiBootRaf);
      youkaiBootRaf = 0;
    }
    if (youkaiBootVoiceAudio) {
      try {
        youkaiBootVoiceAudio.pause();
        youkaiBootVoiceAudio.currentTime = 0;
      } catch {}
      youkaiBootVoiceAudio = null;
    }
    if (youkaiAudioCtx) {
      try { youkaiAudioCtx.close(); } catch {}
      youkaiAudioCtx = null;
    }
    const vol = Math.min(1, Math.max(0, prefs.volume / 100));
    try { bootVideo.volume = vol; } catch {}
    const yStage = $('youkai-boot-stage');
    if (yStage) yStage.classList.add('hidden');
  }

  function playYoukaiBootTone(kind, value = 0) {
    const vol = Math.min(1, Math.max(0, prefs.volume / 100));
    if (vol <= 0) return;
    try {
      if (!youkaiAudioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) youkaiAudioCtx = new AC();
      }
      const ac = youkaiAudioCtx;
      if (!ac) return;
      if (ac.state === 'suspended') {
        try { ac.resume(); } catch {}
      }
      const now = ac.currentTime;
      const fireTone = (type, freqStart, freqEnd, dur, gainPeak, delay = 0) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now + delay);
        if (freqEnd && freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(freqEnd, now + delay + dur);
        }
        g.gain.setValueAtTime(0.0001, now + delay);
        g.gain.linearRampToValueAtTime(vol * gainPeak, now + delay + Math.min(0.014, dur * 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
        osc.connect(g).connect(ac.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.02);
      };

      const fireNoiseBurst = (durSec, bandFreq, gainPeak) => {
        const len = Math.max(256, Math.floor(ac.sampleRate * durSec));
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = (Math.random() * 2 - 1) * (1 - (i / len) * 0.35);
        }
        const src = ac.createBufferSource();
        src.buffer = buf;
        const filt = ac.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(bandFreq, now);
        filt.Q.setValueAtTime(1.5, now);
        const g = ac.createGain();
        g.gain.setValueAtTime(vol * gainPeak, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
        src.connect(filt).connect(g).connect(ac.destination);
        src.start(now);
        src.stop(now + durSec + 0.01);
      };

      if (kind === 'code') {
        if (value === 0) {
          fireTone('sawtooth', 62, 40, 2.45, 0.13);
          fireTone('sine', 124, 52, 2.2, 0.08);
        }
        const f = 460 + ((value * 211) % 1040);
        fireTone('sawtooth', f, f * 0.85, 0.036, 0.044);
        fireTone('square', f * 1.48, f * 1.2, 0.025, 0.022, 0.008);
      } else if (kind === 'static-hit') {
        fireNoiseBurst(0.09, 1250 + (value % 5) * 280, 0.22);
        fireTone('sawtooth', 165, 58, 0.095, 0.14);
        fireTone('square', 920 + (value % 3) * 210, 190, 0.055, 0.075, 0.015);
      } else if (kind === 'glitch') {
        fireNoiseBurst(0.075, 1600, 0.16);
        fireTone('sawtooth', 310, 88, 0.16, 0.15);
        fireTone('square', 720, 140, 0.11, 0.08, 0.03);
      } else if (kind === 'pop') {
        fireTone('square', 780 + (value % 4) * 140, 420, 0.045, 0.042);
        fireTone('sawtooth', 190, 95, 0.05, 0.04);
      } else if (kind === 'tick') {
        const duck = youkaiBootVoiceAudio && !youkaiBootVoiceAudio.paused && !youkaiBootVoiceAudio.ended ? 0.36 : 1;
        const baseF = 640 + Math.min(620, value * 5.8);
        fireTone('sine', 94, 46, 0.085, 0.085 * duck);
        fireTone('sine', baseF, baseF * 1.03, 0.06, 0.07 * duck);
        fireTone('triangle', baseF * 1.5, baseF * 1.5, 0.04, 0.03 * duck, 0.01);
      } else if (kind === 'climax') {
        fireTone('sine', 145, 32, 0.62, 0.28);
        fireNoiseBurst(0.52, 680, 0.26);
        fireTone('sawtooth', 190, 980, 0.32, 0.14);
        fireTone('sawtooth', 920, 110, 0.48, 0.16, 0.18);
      }
    } catch {}
  }

  function startYoukaiBootOverlay(videoEl = bootVideo) {
    stopYoukaiBoot();
    const runId = youkaiBootRunId;
    const yStage = $('youkai-boot-stage');
    const yCanvas = $('youkai-boot-canvas');
    if (!yStage || !yCanvas) return;

    if ($('boot-top-left')) $('boot-top-left').textContent = 'H.D.D // GIAO THỨC XÂM NHẬP';
    if ($('boot-top-right')) $('boot-top-right').innerHTML = 'YOUKAI.OS <b>OVERRIDE</b>';
    if ($('boot-foot-title')) $('boot-foot-title').textContent = 'YOUKAI.OS // ĐANG TIÊM MÃ XÂM NHẬP';
    yStage.classList.remove('hidden');

    const ctx = yCanvas.getContext('2d');
    const sceneCanvas = document.createElement('canvas');
    sceneCanvas.width = 760;
    sceneCanvas.height = 314;
    const sctx = sceneCanvas.getContext('2d');

    const glitchTmpCanvas = document.createElement('canvas');
    glitchTmpCanvas.width = 760;
    glitchTmpCanvas.height = 314;
    const gctx = glitchTmpCanvas.getContext('2d');

    // Offscreen 260x260 buffer for vertical odometer digit reel + 3D spherical bulge distortion
    const digitCanvas = document.createElement('canvas');
    digitCanvas.width = 260;
    digitCanvas.height = 260;
    const dctx = digitCanvas.getContext('2d');

    let dpr = 1;
    let cw = 1280;
    let ch = 720;
    let sw = 760;
    let sh = 314;
    const resizeCanvas = () => {
      dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      cw = window.innerWidth || 1280;
      ch = window.innerHeight || 720;
      yCanvas.width = Math.round(cw * dpr);
      yCanvas.height = Math.round(ch * dpr);
      const fit = Math.min(cw / 1600, ch / 900);
      const vw = 1600 * fit;
      const vh = 900 * fit;
      const cH = vh - vh * 0.264;
      sw = Math.min(960, Math.max(480, Math.round(vw * 0.62)));
      sh = Math.min(440, Math.max(220, Math.round(cH * 0.62)));
      sceneCanvas.width = sw;
      sceneCanvas.height = sh;
      glitchTmpCanvas.width = sw;
      glitchTmpCanvas.height = sh;
    };
    resizeCanvas();

    // Pre-cue Fairy's boot.webm to 0.18s (right at opening CRT horizontal slit) while paused so Stage 1 has zero black frame hang
    try { videoEl.currentTime = 0.18; } catch {}

    // Unified Deep Neon Magenta-Crimson palette matching #yokai-video-recolor & canonical ZZZ Youkai
    const YK = {
      void: '#050003',
      dark: '#14010a',
      deep: '#38031c',
      mid: '#9e0a52',
      main: '#df126f',
      hot: '#ff2e93',
      bright: '#ff6eb6',
      core: '#ffeaf5',
    };

    // Dark murky charcoal, burned plum & dirty ash static noise texture for Stage 0 CRT overlay
    const redStaticCanvas = document.createElement('canvas');
    redStaticCanvas.width = 256;
    redStaticCanvas.height = 128;
    const rStaticCtx = redStaticCanvas.getContext('2d');
    if (rStaticCtx) {
      rStaticCtx.fillStyle = '#060104';
      rStaticCtx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 650; i += 1) {
        const rx = (i * 151 + 19) % 256;
        const ry = (i * 89 + 7) % 128;
        const rw = 4 + ((i * 23) % 34);
        const rh = 1 + (i % 3);
        const pick = i % 5;
        rStaticCtx.fillStyle = pick === 0
          ? 'rgba(88, 22, 56, 0.48)'
          : pick === 1
            ? 'rgba(52, 10, 32, 0.56)'
            : pick === 2
              ? 'rgba(128, 108, 120, 0.28)'
              : 'rgba(6, 1, 4, 0.85)';
        rStaticCtx.fillRect(rx, ry, rw, rh);
        if (rx + rw > 256) rStaticCtx.fillRect(rx - 256, ry, rw, rh);
      }
      for (let b = 0; b < 10; b += 1) {
        const sy = (b * 13 + 3) % 128;
        rStaticCtx.fillStyle = b % 2 === 0 ? 'rgba(88, 22, 56, 0.16)' : 'rgba(6, 1, 4, 0.66)';
        rStaticCtx.fillRect(0, sy, 256, 2);
      }
    }

    // Offscreen 512x256 horizontal analog VHS/CRT streak texture matching macro_backdrop streaks
    const vhsStreakCanvas = document.createElement('canvas');
    vhsStreakCanvas.width = 512;
    vhsStreakCanvas.height = 256;
    const streakCtx = vhsStreakCanvas.getContext('2d');
    if (streakCtx) {
      streakCtx.fillStyle = 'rgb(128, 128, 128)';
      streakCtx.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 900; i += 1) {
        const x = (i * 197 + 31) % 512;
        const y = (i * 73 + 11) % 256;
        const w = 18 + (i * 29) % 78;
        const h = 1 + (i % 4);
        const bright = i % 2 === 0;
        streakCtx.fillStyle = bright
          ? `rgba(218, 198, 210, ${(0.08 + (i % 5) * 0.035).toFixed(2)})`
          : `rgba(52, 24, 42, ${(0.1 + (i % 5) * 0.04).toFixed(2)})`;
        streakCtx.fillRect(x, y, w, h);
        if (x + w > 512) streakCtx.fillRect(x - 512, y, w, h);
      }
      for (let b = 0; b < 8; b += 1) {
        const y = (b * 33 + 7) % 256;
        const bh = 8 + (b % 3) * 6;
        streakCtx.fillStyle = b % 2 === 0 ? 'rgba(182, 148, 168, 0.08)' : 'rgba(64, 34, 52, 0.1)';
        streakCtx.fillRect(0, y, 512, bh);
      }
    }

    // Offscreen 256x128 coarse analog VHS granular static matching 8371a6aa.jpg (black/plum/chalk speckle clusters)
    const vhsGrainStaticCanvas = document.createElement('canvas');
    vhsGrainStaticCanvas.width = 256;
    vhsGrainStaticCanvas.height = 128;
    const vhsGrainCtx = vhsGrainStaticCanvas.getContext('2d');
    if (vhsGrainCtx) {
      vhsGrainCtx.fillStyle = '#28091b';
      vhsGrainCtx.fillRect(0, 0, 256, 128);
      // Faint eroded static digit silhouettes in background
      vhsGrainCtx.fillStyle = 'rgba(232, 198, 218, 0.16)';
      vhsGrainCtx.font = '900 54px "Impact", "Arial Black", sans-serif';
      vhsGrainCtx.textAlign = 'center';
      vhsGrainCtx.textBaseline = 'middle';
      vhsGrainCtx.fillText('033 26', 128, 66);
      for (let i = 0; i < 2400; i += 1) {
        const gx = (i * 173 + (i % 7) * 29) % 256;
        const gy = (i * 97 + (i % 11) * 13) % 128;
        const gw = 1 + ((i * 5) % 3);
        const gh = 1 + (i % 2);
        const tone = i % 7;
        vhsGrainCtx.fillStyle = tone < 2
          ? 'rgba(14, 2, 9, 0.85)'
          : tone < 4
            ? 'rgba(138, 26, 88, 0.78)'
            : tone === 4
              ? 'rgba(206, 68, 144, 0.72)'
              : 'rgba(242, 230, 238, 0.76)';
        vhsGrainCtx.fillRect(gx, gy, gw, gh);
      }
      for (let s = 0; s < 28; s += 1) {
        const sy = (s * 43 + 5) % 128;
        const sx = (s * 61) % 192;
        const swSeg = 18 + (s % 5) * 16;
        vhsGrainCtx.fillStyle = s % 3 === 0 ? 'rgba(12, 2, 8, 0.65)' : 'rgba(242, 230, 238, 0.34)';
        vhsGrainCtx.fillRect(sx, sy, swSeg, 1);
      }
    }

    const setHudPct = (pct, titleText) => {
      const clamped = Math.min(100, Math.max(0, pct));
      bootBar.style.width = `${clamped.toFixed(1)}%`;
      bootPct.textContent = `${Math.round(clamped)}%`;
      if (titleText && $('boot-foot-title') && $('boot-foot-title').textContent !== titleText) {
        $('boot-foot-title').textContent = titleText;
      }
    };

    const SAFE_SEEK_BURST_S = 6.24;
    const T_BAR_CUTOFF_S = 4.32;
    const HACK_DURATION_MS = 2650;
    const ORB_DURATION_MS = 4950;
    const FLARE_DURATION_MS = 260;

    // Dangerous Crimson/Black CRT Kernel Intrusion + ZZZ group_info exploit code
    const FAIRY_OS_WINDOW_CODE = [
      '!! CRITICAL_BREACH :: ROOT_HIJACK [0x61F0_A8] !!',
      'UNAUTHORIZED_ACCESS -> KERNEL_OVERRIDE_ACTIVE',
      'FIREWALL_DESTROYED // FAIRY_DAEMON_KILLED',
      '/* export the group_info to a user-space array */',
      'struct group_info *groups_alloc(int gidsetsize) {',
      '  nblocks = (gidsetsize + NGROUPS_PER_BLOCK - 1);',
      '  group_info = kmalloc(sizeof(*group_info), GFP_USER);',
      '  if (group_info->blocks[i] = b) return -ENOMEM;',
      '  groups_to_user(gid_t __user *grouplist, ...);',
      '  if (!b) goto out_undo_partial_alloc;',
      'out_undo_partial_alloc:',
      '  while (--i >= 0) free_page(blocks[i]);',
      '404 // UNKNOWN_ENTITY_DETECTED :: YOUKAI.OS',
      'MEMORY_DUMP_OVERFLOW -> SYSTEM_COMPROMISED',
      'Error loading operating system // BOOT_HIJACKED',
      'System.loadLibrary("AudioProcessingAgent") -> BLOCKED',
      '>> INJECTING PAYLOAD_YOUKAI_V3 [FORCE_MOUNT] <<',
    ];

    // Cascading Black & Youkai-Red dangerous CRT terminal windows blanketing Stage 0
    const CODE_WINDOWS = [
      { x: -0.02, y: -0.04, w: 0.38, h: 0.56, spd: 2.2, off: 0, title: 'CRITICAL // KERNEL_HIJACK' },
      { x: 0.31, y: -0.03, w: 0.39, h: 0.54, spd: 2.8, off: 5, title: 'FAIRY.SYS // TERMINATED' },
      { x: 0.65, y: -0.04, w: 0.38, h: 0.57, spd: 2.4, off: 9, title: 'ERR 404 // UNKNOWN_ENTITY' },
      { x: -0.02, y: 0.48, w: 0.37, h: 0.56, spd: 2.6, off: 13, title: 'ENOMEM // BUFFER_OVERFLOW' },
      { x: 0.33, y: 0.46, w: 0.36, h: 0.58, spd: 3.1, off: 2, title: 'ROOT_OVERRIDE // [0x61F0]' },
      { x: 0.66, y: 0.47, w: 0.36, h: 0.57, spd: 2.5, off: 7, title: 'BREACH // FORCE_UNMOUNT' },
      { x: 0.05, y: 0.14, w: 0.41, h: 0.55, spd: 3.6, off: 1, title: 'ALERT // SYSTEM COMPROMISED', hero: true },
      { x: 0.52, y: 0.22, w: 0.44, h: 0.58, spd: 4.0, off: 8, title: 'YOUKAI.OS // PAYLOAD INJECT', hero: true },
      { x: 0.21, y: 0.08, w: 0.58, h: 0.78, spd: 4.4, off: 0, title: 'FATAL // H.D.D ACCESS VIOLATION', centerHero: true },
    ];

    const SMOKE_PUFFS = [
      { ax: -0.24, ay: -0.1, rx: 0.44, speed: 0.28, dark: true, ph: 0.2 },
      { ax: 0.26, ay: 0.08, rx: 0.46, speed: -0.22, dark: false, ph: 1.5 },
      { ax: -0.14, ay: 0.18, rx: 0.38, speed: 0.35, dark: false, ph: 2.9 },
      { ax: 0.16, ay: -0.18, rx: 0.4, speed: -0.31, dark: true, ph: 4.1 },
      { ax: 0.0, ay: 0.0, rx: 0.6, speed: 0.16, dark: false, ph: 5.2 },
      { ax: 0.34, ay: -0.04, rx: 0.34, speed: -0.19, dark: true, ph: 0.8 },
    ];

    const BUBBLES = Array.from({ length: 14 }, (_, idx) => ({
      xSeed: ((idx * 37) % 100) / 100,
      speed: 0.22 + (idx % 4) * 0.09,
      size: 0.015 + (idx % 3) * 0.009,
      ph: idx * 0.9,
    }));

    let stage = 'hack-code';
    let stageStartMs = performance.now();
    let prevPctVal = -1;
    let pctChangeMs = stageStartMs;
    let displayLiquidPct = 0;
    let waveSplash = 0;
    let lastCodeTick = -1;
    let lastStaticGlitchIdx = -1;
    let codeBassPlayed = false;
    let climaxSfxPlayed = false;
    let glitch63Played = false;
    let syncBlink1Played = false;
    let syncBlink2Played = false;
    let bootVoiceTriggered = false;
    let videoPreStarted = false;
    let seekIssued = false;
    const hddPopPlayed = new Set();
    const rippleWaves = [];

    const startBootVideoWithFallback = (targetTime) => {
      if (Math.abs((Number(videoEl.currentTime) || 0) - targetTime) > 0.08) {
        try { videoEl.currentTime = targetTime; } catch {}
      }
      const vol = Math.min(1, Math.max(0, prefs.volume / 100));
      const allowAudio = targetTime < 4.10 || targetTime >= 6.10;
      try {
        videoEl.volume = allowAudio ? vol : 0;
        videoEl.muted = !allowAudio || vol === 0;
      } catch {}
      const p = videoEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (youkaiBootRunId !== runId || phase !== 'boot' || activePersona !== 'youkai') return;
          try {
            videoEl.muted = true;
            videoEl.play().catch(() => {});
          } catch {}
        });
      }
    };

    // Draws 2.39:1 cinema letterbox matte matching boot.webm (0..13.2% and 86.8..100%)
    const drawLetterboxBars = (vx, vy, vw, vh) => {
      const barH = vh * 0.132;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cw, vy + barH);
      ctx.fillRect(0, vy + vh - barH, cw, ch - (vy + vh - barH));
      if (vx > 0) {
        ctx.fillRect(0, 0, vx, ch);
        ctx.fillRect(vx + vw, 0, cw - (vx + vw), ch);
      }
    };

    // 7-layer old-CRT television compositor supporting two-tone Black & Youkai-Red danger mode & dark orb rim
    const compositeCrtTelevision = (vx, cyTop, vw, cH, nowMs, overexposure = 0, masterAlpha = 1, opts = {}) => {
      const twoToneRed = Boolean(opts && opts.twoToneRed);
      const jitterX = Number(opts && opts.jitterX) || 0;
      const jitterY = Number(opts && opts.jitterY) || 0;

      ctx.save();
      ctx.beginPath();
      ctx.rect(vx, cyTop, vw, cH);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Layer 1: Soft optical CRT defocus (murky dark contrast in Stage 0)
      ctx.globalAlpha = masterAlpha;
      ctx.filter = twoToneRed ? 'blur(0.85px) contrast(1.06) saturate(0.82) brightness(0.86)' : 'blur(0.95px) contrast(0.94) saturate(0.92)';
      ctx.drawImage(sceneCanvas, vx + jitterX, cyTop + jitterY, vw, cH);
      ctx.filter = 'none';

      // Layer 2: Horizontal phosphor smear echoes
      ctx.globalCompositeOperation = 'screen';
      const smearOffset = twoToneRed ? vw * 0.008 : vw * 0.0055;
      ctx.globalAlpha = ((twoToneRed ? 0.22 : 0.2) + overexposure * 0.14) * masterAlpha;
      ctx.filter = twoToneRed ? 'blur(2.8px)' : 'blur(2.4px)';
      ctx.drawImage(sceneCanvas, vx + jitterX + smearOffset, cyTop + jitterY, vw, cH);
      ctx.globalAlpha = ((twoToneRed ? 0.16 : 0.14) + overexposure * 0.10) * masterAlpha;
      ctx.drawImage(sceneCanvas, vx + jitterX - smearOffset * 0.78, cyTop + jitterY, vw, cH);
      ctx.filter = 'none';

      // Layer 3: Subdued halation bloom
      ctx.globalAlpha = ((twoToneRed ? 0.20 : 0.28) + overexposure * 0.18) * masterAlpha;
      ctx.filter = 'blur(10px)';
      ctx.drawImage(sceneCanvas, vx + jitterX, cyTop + jitterY, vw, cH);
      ctx.filter = 'none';

      // Layer 4: CRT tube shading
      ctx.globalAlpha = masterAlpha;
      if (!twoToneRed) {
        ctx.fillStyle = 'rgba(34, 8, 20, 0.14)';
        ctx.fillRect(vx, cyTop, vw, cH);

        const glx = vx + vw * 0.34;
        const gly = cyTop + cH * 0.48;
        const glGrad = ctx.createRadialGradient(glx, gly, cH * 0.04, glx, gly, cH * 0.62);
        glGrad.addColorStop(0, 'rgba(170, 134, 156, 0.12)');
        glGrad.addColorStop(0.55, 'rgba(110, 42, 74, 0.06)');
        glGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = glGrad;
        ctx.fillRect(vx, cyTop, vw, cH);
      }

      const barH = cH * (twoToneRed ? 0.14 : 0.18);
      const rollY = cyTop + ((nowMs * (twoToneRed ? 0.095 : 0.042)) % (cH + barH)) - barH;
      const rGrad = ctx.createLinearGradient(0, rollY, 0, rollY + barH);
      rGrad.addColorStop(0, 'transparent');
      rGrad.addColorStop(0.5, twoToneRed ? 'rgba(82, 20, 52, 0.14)' : 'rgba(215, 175, 198, 0.065)');
      rGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = rGrad;
      ctx.fillRect(vx, rollY, vw, barH);

      // Layer 5: Tiled analog static (murky overlay blend in Stage 0 to avoid neon translucency)
      if (twoToneRed && redStaticCanvas) {
        const frameBucket = Math.floor(nowMs / 60);
        const jx = (frameBucket * 131) % 256;
        const jy = (frameBucket * 59) % 128;
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = Math.min(0.65, 0.28 + overexposure * 0.18) * masterAlpha;
        for (let gy = cyTop - jy; gy < cyTop + cH; gy += 128) {
          for (let gx = vx - jx; gx < vx + vw; gx += 256) {
            ctx.drawImage(redStaticCanvas, gx, gy);
          }
        }
      } else if (vhsStreakCanvas) {
        const frameBucket = Math.floor(nowMs / 40);
        const jx = (frameBucket * 113) % 512;
        const jy = (frameBucket * 37) % 256;
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = (0.3 + overexposure * 0.12) * masterAlpha;
        for (let gy = cyTop - jy; gy < cyTop + cH; gy += 256) {
          for (let gx = vx - jx; gx < vx + vw; gx += 512) {
            ctx.drawImage(vhsStreakCanvas, gx, gy);
          }
        }
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.08 * masterAlpha;
        for (let gy = cyTop - jy; gy < cyTop + cH; gy += 256) {
          for (let gx = vx - jx; gx < vx + vw; gx += 512) {
            ctx.drawImage(vhsStreakCanvas, gx, gy);
          }
        }
      }

      // Layer 6: Bold CRT horizontal scanlines (deep black ~122 lines in two-tone Stage 0!)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = masterAlpha;
      const pitch = twoToneRed ? Math.max(3.5, cH / 122) : Math.max(3, cH / 148);
      const darkH = Math.max(1.5, pitch * (twoToneRed ? 0.54 : 0.48));
      ctx.fillStyle = twoToneRed
        ? `rgba(0, 0, 0, ${(0.66 - overexposure * 0.08).toFixed(2)})`
        : `rgba(10, 1, 6, ${(0.48 - overexposure * 0.12).toFixed(2)})`;
      for (let y = cyTop; y < cyTop + cH; y += pitch) {
        ctx.fillRect(vx, y, vw, darkH);
      }
      if (!twoToneRed) {
        ctx.fillStyle = `rgba(255, 224, 240, ${(0.06 + overexposure * 0.05).toFixed(3)})`;
        for (let y = cyTop + darkH; y < cyTop + cH; y += pitch) {
          ctx.fillRect(vx, y, vw, 1);
        }
      }

      // Layer 7: Deep black-crimson CRT corner vignette
      const vig = ctx.createRadialGradient(
        vx + vw * 0.5,
        cyTop + cH * 0.5,
        cH * 0.28,
        vx + vw * 0.5,
        cyTop + cH * 0.5,
        vw * 0.68
      );
      vig.addColorStop(0, 'transparent');
      vig.addColorStop(0.66, twoToneRed ? 'rgba(0, 0, 0, 0.36)' : 'rgba(10, 1, 6, 0.32)');
      vig.addColorStop(1, twoToneRed ? 'rgba(0, 0, 0, 0.88)' : 'rgba(4, 0, 2, 0.86)');
      ctx.fillStyle = vig;
      ctx.fillRect(vx, cyTop, vw, cH);

      ctx.restore();
    };

    const drawConcaveStarCrown = (targetCtx, cx, cy, rOuter, rMid, rotRad, strokeColor, fillColor) => {
      targetCtx.save();
      targetCtx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const a0 = (k * Math.PI) / 4 + rotRad;
        const a1 = ((k + 1) * Math.PI) / 4 + rotRad;
        const aMid = a0 + Math.PI / 8;
        const x0 = cx + rOuter * Math.cos(a0);
        const y0 = cy + rOuter * Math.sin(a0);
        const xm = cx + rMid * Math.cos(aMid);
        const ym = cy + rMid * Math.sin(aMid);
        const x1 = cx + rOuter * Math.cos(a1);
        const y1 = cy + rOuter * Math.sin(a1);
        if (k === 0) targetCtx.moveTo(x0, y0);
        targetCtx.quadraticCurveTo(xm, ym, x1, y1);
      }
      targetCtx.closePath();
      if (fillColor) {
        targetCtx.fillStyle = fillColor;
        targetCtx.fill();
      }
      if (strokeColor) {
        targetCtx.strokeStyle = strokeColor;
        targetCtx.lineWidth = Math.max(2, rOuter * 0.02);
        targetCtx.lineJoin = 'round';
        targetCtx.stroke();
      }
      targetCtx.restore();
    };

    // Shared vintage ZZZ / boot.webm CRT window chrome: dark murky burned-plum header, heavy black smudges & dirty ash body
    const drawVintageCrtWindowChrome = (targetCtx, x, y, w, h, titleH, isDimBg = false, variant = 'code', seedOffset = 0) => {
      const alphaScale = isDimBg ? 0.84 : 0.97;
      const bodyY = y + titleH;
      const bodyH = Math.max(4, h - titleH);

      // Murky dusty ash-grey CRT base (much darker & dirtier than clean white/pink)
      const bodyGrad = targetCtx.createLinearGradient(x, bodyY, x + w, y + h);
      bodyGrad.addColorStop(0, `rgba(164, 150, 159, ${alphaScale})`);
      bodyGrad.addColorStop(0.48, `rgba(184, 172, 180, ${alphaScale})`);
      bodyGrad.addColorStop(1, `rgba(142, 128, 137, ${alphaScale})`);
      targetCtx.fillStyle = bodyGrad;
      targetCtx.fillRect(x, bodyY, w, bodyH);

      // Horizontal VHS tape grime texture across entire body
      if (vhsStreakCanvas) {
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.rect(x, bodyY, w, bodyH);
        targetCtx.clip();
        targetCtx.globalAlpha = 0.42;
        const sx = (seedOffset * 47) % 256;
        const sy = (seedOffset * 19) % 128;
        targetCtx.drawImage(vhsStreakCanvas, sx, sy, 256, 128, x, bodyY, w, bodyH);
        targetCtx.restore();
      }

      // Heavy asymmetrical dark-charcoal/plum smudges covering 50%-65% of body ("ám đen" & "lem đen")
      if (variant === 'alert') {
        const topSmudge = targetCtx.createLinearGradient(x, bodyY, x, bodyY + bodyH * 0.30);
        topSmudge.addColorStop(0, 'rgba(12, 2, 8, 0.78)');
        topSmudge.addColorStop(0.55, 'rgba(18, 4, 12, 0.34)');
        topSmudge.addColorStop(1, 'rgba(18, 4, 12, 0)');
        targetCtx.fillStyle = topSmudge;
        targetCtx.fillRect(x, bodyY, w, bodyH * 0.30);

        const midY = bodyY + bodyH * 0.18;
        const midH = bodyH * 0.58;
        const midSmudgeH = targetCtx.createLinearGradient(x, midY, x + w * 0.82, midY);
        midSmudgeH.addColorStop(0, 'rgba(14, 2, 9, 0.68)');
        midSmudgeH.addColorStop(0.58, 'rgba(22, 5, 15, 0.48)');
        midSmudgeH.addColorStop(1, 'rgba(22, 5, 15, 0)');
        targetCtx.fillStyle = midSmudgeH;
        targetCtx.fillRect(x, midY, w * 0.84, midH);

        const botSmudge = targetCtx.createLinearGradient(x, y + h, x, bodyY + bodyH * 0.68);
        botSmudge.addColorStop(0, 'rgba(12, 2, 8, 0.74)');
        botSmudge.addColorStop(1, 'rgba(12, 2, 8, 0)');
        targetCtx.fillStyle = botSmudge;
        targetCtx.fillRect(x, bodyY + bodyH * 0.68, w, bodyH * 0.32);
      } else {
        const leftSmudge = targetCtx.createLinearGradient(x, bodyY, x + w * 0.45, bodyY);
        leftSmudge.addColorStop(0, 'rgba(14, 2, 9, 0.52)');
        leftSmudge.addColorStop(1, 'rgba(14, 2, 9, 0)');
        targetCtx.fillStyle = leftSmudge;
        targetCtx.fillRect(x, bodyY, w * 0.45, bodyH * 0.55);

        const lowerSmudge = targetCtx.createLinearGradient(x, bodyY + bodyH * 0.34, x, y + h);
        lowerSmudge.addColorStop(0, 'rgba(18, 3, 12, 0)');
        lowerSmudge.addColorStop(0.28, 'rgba(18, 3, 12, 0.68)');
        lowerSmudge.addColorStop(1, 'rgba(8, 1, 5, 0.92)');
        targetCtx.fillStyle = lowerSmudge;
        targetCtx.fillRect(x, bodyY + bodyH * 0.34, w, bodyH * 0.66);
      }

      // Header bar: murky dark burned-plum center, dirty smoked-ash ends
      const hAlpha = isDimBg ? 0.88 : 0.98;
      const hdrGrad = targetCtx.createLinearGradient(x, y, x + w, y);
      hdrGrad.addColorStop(0.00, `rgba(104, 86, 97, ${hAlpha})`);
      hdrGrad.addColorStop(0.12, `rgba(76, 44, 63, ${hAlpha})`);
      hdrGrad.addColorStop(0.24, `rgba(54, 10, 36, ${hAlpha})`);
      hdrGrad.addColorStop(0.44, `rgba(78, 14, 52, ${hAlpha})`);
      hdrGrad.addColorStop(0.60, `rgba(48, 8, 32, ${hAlpha})`);
      hdrGrad.addColorStop(0.76, `rgba(92, 68, 82, ${hAlpha})`);
      hdrGrad.addColorStop(0.90, `rgba(152, 140, 148, ${hAlpha})`);
      hdrGrad.addColorStop(1.00, `rgba(124, 110, 119, ${hAlpha})`);
      targetCtx.fillStyle = hdrGrad;
      targetCtx.fillRect(x, y, w, titleH);

      // Dense VHS streaks & heavy black CRT scanlines slicing right through the title bar
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(x, y, w, titleH);
      targetCtx.clip();
      if (vhsStreakCanvas) {
        targetCtx.globalAlpha = 0.38;
        targetCtx.drawImage(vhsStreakCanvas, (seedOffset * 31) % 256, (seedOffset * 13) % 128, 256, 96, x, y, w, titleH);
        targetCtx.globalAlpha = 1;
      }
      targetCtx.fillStyle = 'rgba(8, 1, 5, 0.44)';
      for (let sy = 0; sy < titleH; sy += 2) {
        targetCtx.fillRect(x, y + sy, w, 1);
      }
      for (let hs = 0; hs < 9; hs += 1) {
        const hy = y + ((hs * 3 + (seedOffset % 3)) % Math.max(4, Math.floor(titleH)));
        const hx = x + (((hs * 37 + seedOffset * 13) % 36) / 100) * w;
        const hw = w * (0.42 + ((hs * 19) % 52) / 100);
        targetCtx.fillStyle = 'rgba(10, 1, 6, 0.55)';
        targetCtx.fillRect(hx, hy, hw, hs % 2 === 0 ? 1.6 : 1);
      }
      targetCtx.restore();

      // 3 murky off-white circular buttons on top-right with thin CRT streaks across them
      const dotR = Math.max(3.4, titleH * 0.33);
      for (let d = 0; d < 3; d += 1) {
        const bx = x + w - (dotR * 1.65 + d * dotR * 2.55);
        const by = y + titleH * 0.5;
        targetCtx.fillStyle = isDimBg ? 'rgba(186, 174, 181, 0.82)' : '#ccc0c7';
        targetCtx.beginPath();
        targetCtx.arc(bx, by, dotR, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.strokeStyle = 'rgba(32, 8, 22, 0.48)';
        targetCtx.lineWidth = 0.9;
        targetCtx.stroke();
      }
      targetCtx.fillStyle = 'rgba(10, 1, 6, 0.34)';
      for (let bs = 0; bs < 3; bs += 1) {
        const byStreak = y + titleH * (0.28 + bs * 0.22);
        targetCtx.fillRect(x + w - dotR * 9, byStreak, dotR * 8.6, 1);
      }

      // Muted grey-chalk outer border + dark divider below title bar
      targetCtx.strokeStyle = isDimBg ? 'rgba(176, 164, 172, 0.72)' : '#c4b8c0';
      targetCtx.lineWidth = Math.max(2.0, Math.min(3.2, w * 0.0075));
      targetCtx.strokeRect(x, y, w, h);

      targetCtx.strokeStyle = 'rgba(22, 6, 15, 0.92)';
      targetCtx.lineWidth = 1.6;
      targetCtx.beginPath();
      targetCtx.moveTo(x + 1, bodyY);
      targetCtx.lineTo(x + w - 1, bodyY);
      targetCtx.stroke();
    };

    // Reusable granular analog VHS noise overlay (from 8371a6aa.jpg canvas)
    const drawVhsGranularStaticOverlay = (targetCtx, x, y, w, h, intensity, seedOffset = 0) => {
      if (!vhsGrainStaticCanvas || intensity <= 0.01) return;
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(x, y, w, h);
      targetCtx.clip();
      targetCtx.globalAlpha = Math.max(0, Math.min(1, intensity));
      const sx = ((seedOffset * 73) % 128);
      const sy = ((seedOffset * 41) % 64);
      targetCtx.drawImage(vhsGrainStaticCanvas, sx, sy, 256 - sx, 128 - sy, x, y, w, h);
      targetCtx.restore();
    };

    const drawVintageCrtScanlines = (targetCtx, x, bodyY, w, bodyH, seedOffset = 0, glitchBurst = 0) => {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(x + 1, bodyY, Math.max(1, w - 2), bodyH);
      targetCtx.clip();

      // Dense dark CRT raster scanlines matching dirty murky boot.webm texture
      for (let sy = 0; sy < bodyH; sy += 2) {
        const band = ((Math.floor(sy * 0.5) + seedOffset) * 37) % 13;
        targetCtx.fillStyle = band < 5
          ? 'rgba(10, 1, 6, 0.38)'
          : band > 10
            ? 'rgba(208, 196, 204, 0.12)'
            : 'rgba(24, 6, 16, 0.24)';
        targetCtx.fillRect(x, bodyY + sy, w, 1);
      }

      // 16 irregular thick & thin black horizontal streaks ("sọc đen")
      const blackBandCount = 16;
      for (let bi = 0; bi < blackBandCount; bi += 1) {
        const fracY = (((bi * 23 + seedOffset * 17 + (bi % 4) * 5) % 94) + 3) / 100;
        const sy = bodyY + fracY * bodyH;
        const thick = 1.5 + ((bi + seedOffset) % 4) * 1.1;
        const alpha = 0.38 + ((bi * 7 + seedOffset) % 5) * 0.095;
        const partial = bi % 3 === 1;
        const sx = partial ? x + ((bi * 19 + seedOffset) % 24) * 0.01 * w : x;
        const swSeg = partial ? w * (0.55 + ((bi * 13 + seedOffset) % 35) * 0.01) : w;
        targetCtx.fillStyle = `rgba(10, 1, 6, ${alpha.toFixed(2)})`;
        targetCtx.fillRect(sx, sy, swSeg, thick);
      }

      // 6 murky grey horizontal streaks cutting across dark smudges
      for (let wi = 0; wi < 6; wi += 1) {
        const fracY = (((wi * 37 + seedOffset * 23 + 11) % 92) + 4) / 100;
        const sy = bodyY + fracY * bodyH;
        const thick = wi % 2 === 0 ? 1.8 : 1.1;
        const alpha = 0.22 + (wi % 3) * 0.04;
        targetCtx.fillStyle = `rgba(196, 184, 192, ${alpha.toFixed(2)})`;
        targetCtx.fillRect(x, sy, w, thick);
      }

      // Faint vertical CRT fold/ripple guides (~17% and ~77% width)
      targetCtx.fillStyle = 'rgba(28, 8, 19, 0.16)';
      targetCtx.fillRect(x + w * 0.17, bodyY, 1.2, bodyH);
      targetCtx.fillRect(x + w * 0.77, bodyY, 1.2, bodyH);

      // Persistent granular VHS grime + burst bars
      drawVhsGranularStaticOverlay(targetCtx, x, bodyY, w, bodyH, 0.22 + glitchBurst * 0.46, seedOffset);

      if (glitchBurst > 0.2 && vhsGrainStaticCanvas) {
        const bandCount = glitchBurst > 0.5 ? 3 : 2;
        for (let gi = 0; gi < bandCount; gi += 1) {
          const bandY = bodyY + (((gi * 39 + seedOffset * 19 + Math.floor(glitchBurst * 20)) % 78) / 100) * bodyH;
          const bandH = Math.max(6, bodyH * (0.10 + (gi % 2) * 0.07));
          targetCtx.save();
          targetCtx.globalAlpha = Math.min(0.85, 0.38 + glitchBurst * 0.45);
          targetCtx.drawImage(vhsGrainStaticCanvas, (gi * 67) % 120, (gi * 29) % 64, 136, 48, x, bandY, w, bandH);
          targetCtx.restore();
        }
      }

      targetCtx.restore();
    };

    const drawVintageAlertBody = (targetCtx, x, bodyY, w, bodyH, bigText, seedOffset = 0, glitchBurst = 0) => {
      const mainPx = Math.max(18, Math.round(bodyH * (bigText.length > 5 ? 0.26 : 0.34)));
      targetCtx.font = `900 ${mainPx}px "Impact", "Arial Black", sans-serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';

      const textW = targetCtx.measureText(bigText).width;
      const bw = Math.min(w * 0.72, Math.max(w * 0.34, textW + mainPx * 0.95));
      const bh = Math.round(mainPx * 1.48);
      const cxBody = x + w * 0.5;
      const cyBody = bodyY + bodyH * 0.5;
      const bx = cxBody - bw * 0.5;
      const by = cyBody - bh * 0.5;

      // Double-bordered dark plum frame hugging text cleanly like boot.webm LOADING ERROR
      targetCtx.strokeStyle = '#1e0814';
      targetCtx.lineWidth = 2.2;
      targetCtx.strokeRect(bx, by, bw, bh);
      targetCtx.lineWidth = 1.1;
      targetCtx.strokeRect(bx + 3.5, by + 3.5, Math.max(8, bw - 7), Math.max(8, bh - 7));

      targetCtx.fillStyle = '#1a0611';
      targetCtx.fillText(bigText, cxBody, cyBody + 1, Math.max(12, bw - 14));

      drawVintageCrtScanlines(targetCtx, x, bodyY, w, bodyH, seedOffset, glitchBurst);
    };

    const drawVintageCodeBody = (targetCtx, x, bodyY, w, bodyH, scrollLines, fontPx, lineH, off = 0, seedOffset = 0, glitchBurst = 0) => {
      const startLine = Math.floor(scrollLines);
      const fracPx = (scrollLines - startLine) * lineH;
      const padLeft = Math.max(8, Math.round(w * 0.045));
      const indentLeft = padLeft + Math.max(12, Math.round(w * 0.055));
      const padTop = Math.max(6, Math.round(bodyH * 0.06));
      const errHeaderPx = Math.max(10, Math.round(fontPx * 1.12));

      // Fixed top diagnostic header & 'Static[' label matching 664a4e5e.jpg
      targetCtx.font = `700 ${errHeaderPx}px "Segoe UI", Tahoma, sans-serif`;
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'top';
      targetCtx.fillStyle = '#1c0814';
      targetCtx.fillText('Error loading operating system ...', x + padLeft, bodyY + padTop, w - padLeft * 2);

      const staticY = bodyY + padTop + errHeaderPx + Math.max(4, Math.round(lineH * 0.28));
      targetCtx.font = `700 ${fontPx}px "Cascadia Code", Consolas, monospace`;
      targetCtx.fillStyle = 'rgba(26, 8, 19, 0.90)';
      targetCtx.fillText('Static[', x + padLeft, staticY, w - padLeft * 2);

      const codeTop = staticY + lineH;
      const rows = Math.ceil((bodyY + bodyH - codeTop) / lineH) + 2;

      for (let r = -1; r < rows; r += 1) {
        const idx = ((startLine + r + off) % FAIRY_OS_WINDOW_CODE.length + FAIRY_OS_WINDOW_CODE.length) % FAIRY_OS_WINDOW_CODE.length;
        const ly = codeTop + r * lineH - fracPx;
        if (ly < codeTop - lineH || ly > bodyY + bodyH) continue;
        const txt = FAIRY_OS_WINDOW_CODE[idx];
        const inDarkSmudge = (ly - bodyY) > bodyH * 0.36;
        const isActive = (r + off) % 4 === 0 || txt.includes('YOUKAI') || txt.includes('404') || txt.includes('ENOMEM');
        if (inDarkSmudge) {
          targetCtx.fillStyle = isActive ? 'rgba(156, 138, 149, 0.38)' : 'rgba(20, 6, 14, 0.88)';
        } else if (isActive) {
          targetCtx.fillStyle = 'rgba(64, 16, 44, 0.16)';
          targetCtx.fillRect(x + 4, ly - 1, w - 8, lineH);
          targetCtx.fillStyle = 'rgba(24, 6, 17, 0.94)';
        } else {
          targetCtx.fillStyle = r % 2 === 0 ? 'rgba(42, 16, 32, 0.86)' : 'rgba(56, 26, 44, 0.80)';
        }
        targetCtx.fillText(txt, x + indentLeft, ly, w - indentLeft - padLeft);
      }

      drawVintageCrtScanlines(targetCtx, x, bodyY, w, bodyH, seedOffset, glitchBurst);
    };

    // Helper rendering vintage murky smoky-ash/burned-plum retro-CRT code terminals matching boot.webm
    const drawFairyStyleCodeWindow = (targetCtx, x, y, w, h, scrollLines, winCfg, elapsedMs, isDimBg = false, dangerMode = false) => {
      const titleH = Math.max(14, Math.round(h * 0.12));
      const fontPx = Math.max(9, Math.round(winCfg.centerHero ? sh * 0.038 : isDimBg ? sh * 0.026 : sh * 0.032));
      const lineH = Math.round(fontPx * 1.34);
      const seedOffset = winCfg.off || 0;

      targetCtx.save();
      const glitchSlot = Math.floor(elapsedMs / 360) + seedOffset;
      const glitchWin = (dangerMode || isDimBg) && (glitchSlot % (dangerMode ? 17 : 19) === 0);
      const glitchBurst = glitchWin ? 0.58 : ((Math.floor(elapsedMs / 180) + seedOffset) % 13 === 0 ? 0.38 : 0);
      drawVintageCrtWindowChrome(targetCtx, x, y, w, h, titleH, isDimBg, glitchWin ? 'alert' : 'code', seedOffset);

      targetCtx.beginPath();
      targetCtx.rect(x + 2, y + titleH + 2, Math.max(2, w - 4), Math.max(2, h - titleH - 4));
      targetCtx.clip();

      const bodyY = y + titleH;
      const bodyH = Math.max(4, h - titleH);
      if (glitchWin) {
        const labels = ['404', 'UNKNOWN', 'ERROR'];
        drawVintageAlertBody(targetCtx, x, bodyY, w, bodyH, labels[(seedOffset + glitchSlot) % labels.length], seedOffset, glitchBurst);
      } else {
        drawVintageCodeBody(targetCtx, x, bodyY, w, bodyH, scrollLines, fontPx, lineH, seedOffset, seedOffset, glitchBurst);
      }

      targetCtx.restore();
    };

    // Floating vintage CRT hack OS windows (404 / UNKNOWN / ERROR / live code) overlaid with CRT blur/murk filter
    const drawHddHackPopupWindow = (targetCtx, win, elapsedSec, popProgress, alpha = 1) => {
      const pu = Math.max(0.01, Math.min(1, popProgress));
      const easeOut = 1 - Math.pow(1 - pu, 3);
      const sx = 0.88 + 0.12 * easeOut;
      const sy = 0.14 + 0.86 * easeOut;
      const cx = win.x + win.w * 0.5;
      const cy = win.y + win.h * 0.5;
      const seedOffset = (win.off || 0) + Math.floor(win.x * 0.1);
      const glitchBurst = pu < 0.42
        ? (1 - pu / 0.42) * 0.75
        : (Math.sin(elapsedSec * 7.5 + seedOffset) > 0.86 ? 0.55 : 0);

      targetCtx.save();
      targetCtx.filter = 'blur(0.4px) contrast(0.92) saturate(0.82) brightness(0.90)';
      targetCtx.globalAlpha = Math.max(0, Math.min(1, alpha)) * (0.35 + 0.65 * easeOut);
      targetCtx.translate(cx, cy);
      targetCtx.scale(sx, sy);
      targetCtx.translate(-cx, -cy);

      const isAlert = win.kind === 'alert';
      const titleH = Math.max(16, Math.round(win.h * 0.13));
      drawVintageCrtWindowChrome(targetCtx, win.x, win.y, win.w, win.h, titleH, false, isAlert ? 'alert' : 'code', seedOffset);

      targetCtx.beginPath();
      targetCtx.rect(win.x + 2, win.y + titleH + 2, Math.max(2, win.w - 4), Math.max(2, win.h - titleH - 4));
      targetCtx.clip();

      const bodyY = win.y + titleH;
      const bodyH = Math.max(4, win.h - titleH);
      if (isAlert) {
        drawVintageAlertBody(targetCtx, win.x, bodyY, win.w, bodyH, win.bigText, seedOffset, glitchBurst);
      } else {
        const fontPx = Math.max(9, Math.round(bodyH * 0.082));
        const lineH = Math.round(fontPx * 1.36);
        const scrollLines = elapsedSec * (win.spd || 7.2);
        drawVintageCodeBody(targetCtx, win.x, bodyY, win.w, bodyH, scrollLines, fontPx, lineH, win.off || 0, seedOffset, glitchBurst);
      }

      targetCtx.filter = 'none';
      targetCtx.restore();
    };

    const HACK_GLITCH_WINDOWS = [
      [560, 645],
      [1420, 1515],
      [2160, 2255],
    ];

    const drawHackCodeStage = (elapsedMs, nowMs, vx, cyTop, vw, cH, vy, vh) => {
      const u = Math.min(1, elapsedMs / HACK_DURATION_MS);
      const tSec = elapsedMs * 0.001;

      if (!codeBassPlayed) {
        codeBassPlayed = true;
        playYoukaiBootTone('code', 0);
      }
      const tickBucket = Math.floor(elapsedMs / 65);
      if (tickBucket !== lastCodeTick) {
        lastCodeTick = tickBucket;
        playYoukaiBootTone('code', tickBucket);
      }

      let activeGlitchIdx = -1;
      for (let gi = 0; gi < HACK_GLITCH_WINDOWS.length; gi += 1) {
        const win = HACK_GLITCH_WINDOWS[gi];
        if (elapsedMs >= win[0] && elapsedMs < win[1]) {
          activeGlitchIdx = gi;
          break;
        }
      }
      if (activeGlitchIdx !== -1 && activeGlitchIdx !== lastStaticGlitchIdx) {
        lastStaticGlitchIdx = activeGlitchIdx;
        playYoukaiBootTone('static-hit', activeGlitchIdx);
      }

      const inGlitch = activeGlitchIdx !== -1;
      const inCollapse = elapsedMs >= 2450;
      const frameBucket = Math.floor(elapsedMs / 50);
      const vHoldJitterY = inGlitch ? Math.sin(frameBucket * 2.9 + activeGlitchIdx) * (vh * 0.008) : 0;
      const vHoldJitterX = inGlitch ? ((frameBucket % 2 === 0 ? 1 : -1) * vw * 0.004) : 0;

      if (sctx) {
        sctx.save();
        sctx.clearRect(0, 0, sw, sh);

        // Unified Jet-Black & Deep Magenta-Crimson TV phosphor backdrop
        const bg = sctx.createRadialGradient(sw * 0.5, sh * 0.5, sh * 0.06, sw * 0.5, sh * 0.5, sw * 0.72);
        bg.addColorStop(0, inGlitch ? '#16010b' : '#0c0006');
        bg.addColorStop(0.62, YK.void);
        bg.addColorStop(1, '#020001');
        sctx.fillStyle = bg;
        sctx.fillRect(0, 0, sw, sh);

        if (inCollapse) {
          const cu = Math.min(1, (elapsedMs - 2450) / 200);
          const sy = Math.max(0.015, 1 - cu * 0.985);
          sctx.translate(0, sh * 0.5);
          sctx.scale(1, sy);
          sctx.translate(0, -sh * 0.5);
        }

        // Layer A: Fullscreen rapid-scrolling murky dark burned-plum CRT kernel backdrop (non-neon)
        const bgFontPx = Math.max(15, Math.round(sh * 0.066));
        const bgLineH = Math.round(bgFontPx * 1.24);
        const bgScroll = tSec * 14.5 + u * u * 10;
        const bgStart = Math.floor(bgScroll);
        const bgFrac = (bgScroll - bgStart) * bgLineH;
        const bgRows = Math.ceil(sh / bgLineH) + 2;
        sctx.save();
        sctx.font = `900 ${bgFontPx}px "Cascadia Code", Consolas, monospace`;
        sctx.textAlign = 'left';
        sctx.textBaseline = 'top';
        sctx.shadowBlur = 0;
        const glitchAmp = inGlitch ? 0.55 : 0;
        for (let r = -1; r < bgRows; r += 1) {
          const idx = ((bgStart + r) % FAIRY_OS_WINDOW_CODE.length + FAIRY_OS_WINDOW_CODE.length) % FAIRY_OS_WINDOW_CODE.length;
          const ly = r * bgLineH - bgFrac;
          const wobbleX = Math.sin(r * 1.7 + frameBucket) * (2.5 + glitchAmp * 11);
          const bright = ((r + bgStart) % 3 === 0);
          sctx.fillStyle = bright ? '#48102d' : '#2a071a';
          sctx.fillText(FAIRY_OS_WINDOW_CODE[idx], sw * 0.03 + wobbleX, ly);
        }
        sctx.restore();

        // Layer B: Rapid-scrolling Black & Youkai Magenta-Crimson dangerous CRT terminal windows
        for (let wi = 0; wi < CODE_WINDOWS.length; wi += 1) {
          const wc = CODE_WINDOWS[wi];
          const isBg = !wc.hero && !wc.centerHero;
          const popScale = Math.min(1, 0.92 + (elapsedMs / 220) * 0.08);
          const wx = wc.x * sw;
          const wy = wc.y * sh;
          const ww = wc.w * sw * popScale;
          const wh = wc.h * sh * popScale;
          drawFairyStyleCodeWindow(sctx, wx, wy, ww, wh, tSec * wc.spd * 7.8, wc, elapsedMs, isBg, true);
        }

        // Layer C: Horizontal CRT tracking shear + murky dark grain band + opaque dark 404/YOUKAI badge (never bright translucent neon)
        if (inGlitch && !inCollapse) {
          if (gctx) {
            gctx.clearRect(0, 0, sw, sh);
            gctx.drawImage(sceneCanvas, 0, 0);
            const slices = 8;
            for (let si = 0; si < slices; si += 1) {
              if (((si + frameBucket) % 3) !== 0) continue;
              const sliceY = Math.floor((si / slices) * sh);
              const sliceH = Math.ceil(sh / slices) + 2;
              const shiftX = Math.sin(si * 2.4 + frameBucket * 1.9 + activeGlitchIdx) * (14 + (si % 3) * 10);
              sctx.clearRect(0, sliceY, sw, sliceH);
              sctx.fillStyle = YK.void;
              sctx.fillRect(0, sliceY, sw, sliceH);
              sctx.drawImage(glitchTmpCanvas, 0, sliceY, sw, sliceH, shiftX, sliceY, sw, sliceH);
            }
          }

          sctx.fillStyle = 'rgba(44, 6, 26, 0.58)';
          sctx.fillRect(0, sh * 0.32, sw, sh * 0.36);
          drawVhsGranularStaticOverlay(sctx, 0, sh * 0.32, sw, sh * 0.36, 0.34, frameBucket);

          sctx.fillStyle = 'rgba(5, 0, 3, 0.72)';
          for (let b = 0; b < 5; b += 1) {
            const by = ((b * 71 + frameBucket * 37) % Math.max(20, sh - 12));
            sctx.fillRect(0, by, sw, 4 + (b % 2) * 5);
          }

          // Opaque murky ash-black CRT badge + solid burned-plum/black 404 / YOUKAI / BREACH block lettering
          sctx.save();
          const flashWords = ['BREACH', '404', 'YOUKAI'];
          const word = flashWords[activeGlitchIdx % flashWords.length];
          const gx = sw * 0.5 + (frameBucket % 2 === 0 ? -4 : 4);
          const gy = sh * 0.5;
          const bw = sw * 0.44;
          const bh = sh * 0.34;
          const bx = gx - bw * 0.5;
          const by = gy - bh * 0.5;

          sctx.fillStyle = 'rgba(96, 82, 91, 0.94)';
          sctx.fillRect(bx, by, bw, bh);
          sctx.fillStyle = 'rgba(12, 2, 8, 0.78)';
          sctx.fillRect(bx, by, bw * 0.78, bh);
          sctx.strokeStyle = '#1c0511';
          sctx.lineWidth = 3;
          sctx.strokeRect(bx, by, bw, bh);
          sctx.lineWidth = 1.4;
          sctx.strokeRect(bx + 5, by + 5, bw - 10, bh - 10);

          sctx.font = `900 ${Math.round(sh * 0.22)}px "Impact", "Arial Black", sans-serif`;
          sctx.textAlign = 'center';
          sctx.textBaseline = 'middle';
          sctx.fillStyle = '#481832';
          sctx.fillText(word, gx - 2, gy + 2);
          sctx.strokeStyle = '#7c6270';
          sctx.lineWidth = 2.5;
          sctx.strokeText(word, gx, gy);
          sctx.fillStyle = '#18030e';
          sctx.fillText(word, gx, gy);

          sctx.fillStyle = '#080105';
          for (let sy = by; sy < by + bh; sy += 4) {
            sctx.fillRect(bx, sy, bw, 1.8);
          }
          sctx.restore();
        }

        if (inCollapse) {
          const cu = Math.min(1, (elapsedMs - 2450) / 200);
          sctx.fillStyle = `rgba(20, 3, 12, ${(0.55 + cu * 0.40).toFixed(2)})`;
          sctx.fillRect(0, 0, sw, sh);
        }
        sctx.restore();
      }

      ctx.fillStyle = YK.void;
      ctx.fillRect(vx, cyTop, vw, cH);
      compositeCrtTelevision(vx, cyTop, vw, cH, nowMs, inGlitch ? 0.38 : 0.08, 1, {
        twoToneRed: true,
        jitterX: vHoldJitterX,
        jitterY: vHoldJitterY,
      });
      drawLetterboxBars(vx, vy, vw, vh);
      setHudPct(u * 16, 'YOUKAI.OS // XÂM NHẬP CỬA SỔ MÃ NGUỒN');
    };

    const drawCrimsonArc = (targetCtx, x0, y0, x1, y1, jaggedAmt, seedOffset = 0) => {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.moveTo(x0, y0);
      const segs = 5;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      for (let s = 1; s < segs; s += 1) {
        const f = s / segs;
        const j = Math.sin(s * 3.7 + seedOffset * 2.3) * jaggedAmt;
        targetCtx.lineTo(x0 + dx * f + nx * j, y0 + dy * f + ny * j);
      }
      targetCtx.lineTo(x1, y1);
      targetCtx.shadowColor = '#8c1650';
      targetCtx.shadowBlur = 7;
      targetCtx.strokeStyle = '#a81860';
      targetCtx.lineWidth = Math.max(1.6, len * 0.058);
      targetCtx.stroke();
      targetCtx.shadowBlur = 0;
      targetCtx.strokeStyle = '#dfb8cc';
      targetCtx.lineWidth = Math.max(0.7, len * 0.018);
      targetCtx.stroke();
      targetCtx.restore();
    };

    // Predatory murky CRT Youkai Eye emblem matching the calm dark-crimson CRT tone of mid-orb eye blinks
    const drawLethalYoukaiEye = (targetCtx, cx, cy, eyeR, phaseU, rotRad, impactAmt = 0) => {
      const chOff = 3 + impactAmt * 14;
      const snap = Math.max(0, Math.min(1, phaseU));

      targetCtx.save();
      // Subdued chromatic crown echoes under impact
      targetCtx.save();
      targetCtx.globalAlpha = 0.42;
      drawConcaveStarCrown(targetCtx, cx - chOff, cy, eyeR * 1.46, eyeR * 0.96, rotRad, '#c42472', 'rgba(168, 24, 96, 0.28)');
      targetCtx.globalAlpha = 0.56;
      drawConcaveStarCrown(targetCtx, cx + chOff * 0.8, cy, eyeR * 1.46, eyeR * 0.96, rotRad, '#56082f', 'rgba(86, 8, 47, 0.38)');
      targetCtx.restore();

      // Deep dark black-plum aura cradling crown
      const eyeAura = targetCtx.createRadialGradient(cx, cy, eyeR * 0.4, cx, cy, eyeR * 1.85);
      eyeAura.addColorStop(0, 'rgba(168, 24, 96, 0.32)');
      eyeAura.addColorStop(0.55, 'rgba(16, 1, 8, 0.88)');
      eyeAura.addColorStop(1, 'transparent');
      targetCtx.fillStyle = eyeAura;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, eyeR * 1.85, 0, Math.PI * 2);
      targetCtx.fill();

      // Primary decelerating 8-point concave crown + inner 16-tooth counter-rotating ring
      drawConcaveStarCrown(targetCtx, cx, cy, eyeR * 1.45, eyeR * 0.95, rotRad, '#c42472', 'rgba(16, 1, 8, 0.95)');

      const innerSpikes = 16;
      const iRot = -rotRad * 1.4;
      targetCtx.save();
      targetCtx.beginPath();
      for (let i = 0; i < innerSpikes; i += 1) {
        const a0 = iRot + (i * Math.PI * 2) / innerSpikes;
        const tipR = eyeR * (1.16 + impactAmt * 0.08);
        const baseR = eyeR * 0.96;
        const hw = Math.PI / innerSpikes;
        if (i === 0) targetCtx.moveTo(cx + Math.cos(a0 - hw * 0.7) * baseR, cy + Math.sin(a0 - hw * 0.7) * baseR);
        else targetCtx.lineTo(cx + Math.cos(a0 - hw * 0.7) * baseR, cy + Math.sin(a0 - hw * 0.7) * baseR);
        targetCtx.lineTo(cx + Math.cos(a0) * tipR, cy + Math.sin(a0) * tipR);
        targetCtx.lineTo(cx + Math.cos(a0 + hw * 0.7) * baseR, cy + Math.sin(a0 + hw * 0.7) * baseR);
      }
      targetCtx.closePath();
      targetCtx.fillStyle = '#120109';
      targetCtx.fill();
      targetCtx.strokeStyle = '#a81860';
      targetCtx.lineWidth = Math.max(1.5, eyeR * 0.02);
      targetCtx.stroke();
      targetCtx.restore();

      // Murky smoked grey-lavender unlined Youkai sclera matching mid-orb CRT eye tone
      const scleraR = eyeR * 0.88;
      const scleraGrad = targetCtx.createRadialGradient(cx, cy - scleraR * 0.14, scleraR * 0.12, cx, cy, scleraR);
      scleraGrad.addColorStop(0, '#e2d2dc');
      scleraGrad.addColorStop(0.76, '#cdb8c5');
      scleraGrad.addColorStop(1, '#9e6d89');
      targetCtx.fillStyle = scleraGrad;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, scleraR, 0, Math.PI * 2);
      targetCtx.fill();

      // Concentric muted Youkai iris & pupil rings with smooth impact pulse (zero radial sclera lines)
      const irisPulse = 0.90 + (1 - snap) * 0.12;
      const drawEyeRing = (ratio, color) => {
        targetCtx.fillStyle = color;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, scleraR * ratio * irisPulse, 0, Math.PI * 2);
        targetCtx.fill();
      };
      drawEyeRing(32 / 47.5, '#b56891');
      drawEyeRing(24 / 47.5, '#dfd0d9');
      drawEyeRing(23 / 47.5, '#882458');
      drawEyeRing(15.8 / 47.5, '#460b2a');

      // Bottom-right murky circular specular highlight matching canonical Youkai icon
      targetCtx.fillStyle = '#e8dce3';
      targetCtx.beginPath();
      targetCtx.arc(cx + scleraR * 0.38, cy + scleraR * 0.43, scleraR * (11 / 47.5), 0, Math.PI * 2);
      targetCtx.fill();

      // 4 subdued crimson-plum plasma arcs snapping from crown tips
      for (let ai = 0; ai < 4; ai += 1) {
        const ang0 = rotRad + ai * (Math.PI * 0.5) + 0.3;
        const x0 = cx + Math.cos(ang0) * eyeR * 1.05;
        const y0 = cy + Math.sin(ang0) * eyeR * 1.05;
        const x1 = cx + Math.cos(ang0 + 0.28) * eyeR * (1.42 + impactAmt * 0.22);
        const y1 = cy + Math.sin(ang0 + 0.28) * eyeR * (1.42 + impactAmt * 0.22);
        drawCrimsonArc(targetCtx, x0, y0, x1, y1, eyeR * 0.075, ai + Math.floor(rotRad * 6));
      }

      targetCtx.restore();
    };

    // Draws canonical ZZZ 10-spike hollow rotating ring bezel without flat 2D inner teeth or lock-on clutter
    const drawInGameSpikedBezel = (targetCtx, cx, cy, r, rotRad, isGreyGlitch, pressure = 0) => {
      const spikeCount = 10;
      const outerRingR = r * 1.075;
      const innerRingR = r * 0.945;

      const traceSpikedPolygon = (scaleMult = 1) => {
        const oR = outerRingR * scaleMult;
        targetCtx.beginPath();
        for (let i = 0; i < spikeCount; i += 1) {
          const aBase = rotRad + (i * Math.PI * 2) / spikeCount;
          const aNext = rotRad + ((i + 1) * Math.PI * 2) / spikeCount;
          const tipR = oR * ((i % 2 === 0 ? 1.27 : 1.18) + pressure * 0.055);
          const hw = 0.036;
          if (i === 0) {
            targetCtx.moveTo(cx + Math.cos(aBase - hw) * oR, cy + Math.sin(aBase - hw) * oR);
          } else {
            targetCtx.lineTo(cx + Math.cos(aBase - hw) * oR, cy + Math.sin(aBase - hw) * oR);
          }
          targetCtx.lineTo(cx + Math.cos(aBase) * tipR, cy + Math.sin(aBase) * tipR);
          targetCtx.lineTo(cx + Math.cos(aBase + hw) * oR, cy + Math.sin(aBase + hw) * oR);
          targetCtx.arc(cx, cy, oR, aBase + hw, aNext - hw);
        }
        targetCtx.closePath();
      };

      targetCtx.save();
      targetCtx.shadowColor = isGreyGlitch ? 'rgba(232, 240, 255, 0.72)' : 'rgba(255, 76, 162, 0.88)';
      targetCtx.shadowBlur = 14 + pressure * 8;

      targetCtx.strokeStyle = isGreyGlitch ? 'rgba(84, 94, 110, 0.72)' : 'rgba(38, 4, 20, 0.92)';
      targetCtx.lineWidth = (outerRingR - innerRingR) * 0.96;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, (outerRingR + innerRingR) * 0.5, 0, Math.PI * 2);
      targetCtx.stroke();

      targetCtx.strokeStyle = isGreyGlitch ? 'rgba(245, 250, 255, 0.82)' : '#ff4ca2';
      targetCtx.lineWidth = Math.max(1.5, r * 0.016);
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, innerRingR, 0, Math.PI * 2);
      targetCtx.stroke();

      if (!isGreyGlitch) {
        traceSpikedPolygon(1.03);
        targetCtx.strokeStyle = 'rgba(20, 2, 11, 0.88)';
        targetCtx.lineWidth = Math.max(3.2, r * 0.034);
        targetCtx.lineJoin = 'miter';
        targetCtx.stroke();
      }

      traceSpikedPolygon(1);
      targetCtx.fillStyle = isGreyGlitch ? 'rgba(182, 194, 212, 0.22)' : 'rgba(223, 24, 120, 0.28)';
      targetCtx.fill();
      targetCtx.strokeStyle = isGreyGlitch ? 'rgba(238, 244, 255, 0.9)' : '#df1878';
      targetCtx.lineWidth = Math.max(1.8, r * 0.022);
      targetCtx.lineJoin = 'miter';
      targetCtx.stroke();
      targetCtx.restore();
    };

    // Renders continuous vertical-scroll odometer digits into digitCanvas with 3D spherical lighting falloff
    const renderOdometerDigitsToCanvas = (pctFloat, isGreyGlitch, overexposure) => {
      if (!dctx) return;
      const S = 260;
      const val = Math.max(0, Math.min(100, pctFloat));
      const clampedInt = Math.floor(val);
      const tensCurr = Math.floor(clampedInt / 10);
      const onesCurr = clampedInt % 10;
      const onesNext = (onesCurr + 1) % 10;
      const frac = val - clampedInt;
      const onesRoll = frac;
      const tensChanged = onesCurr === 9 && val < 99.99;
      const tensRoll = tensChanged ? onesRoll : 0;
      const showThreeDigits = clampedInt >= 100;

      dctx.clearRect(0, 0, S, S);
      dctx.save();
      const fontSize = showThreeDigits ? 174 : 228;
      dctx.font = `900 ${fontSize}px "Bahnschrift", "Arial Black", "Segoe UI", sans-serif`;
      dctx.textAlign = 'center';
      dctx.textBaseline = 'middle';

      const slotStepY = S * 0.96;
      const leftX = S * 0.27;
      const rightX = S * 0.73;

      const drawReelDigit = (xCenter, currStr, nextStr, rollFrac) => {
        const velBlur = Math.sin(Math.min(1, rollFrac) * Math.PI);
        const yCurr = S * 0.52 + rollFrac * slotStepY;
        const yNext = S * 0.52 + (rollFrac - 1) * slotStepY;

        dctx.save();
        if (showThreeDigits) {
          dctx.translate(xCenter, 0);
          dctx.scale(0.82, 1);
          dctx.translate(-xCenter, 0);
        }
        if (velBlur > 0.08) {
          dctx.fillStyle = isGreyGlitch ? 'rgba(220, 232, 255, 0.30)' : 'rgba(255, 76, 162, 0.36)';
          dctx.fillText(currStr, xCenter, yCurr - 8 * velBlur);
          dctx.fillText(nextStr, xCenter, yNext - 8 * velBlur);
        }

        dctx.shadowColor = isGreyGlitch ? '#ffffff' : '#ff2e93';
        dctx.shadowBlur = 28 + overexposure * 18;
        dctx.fillStyle = '#ffffff';
        dctx.fillText(currStr, xCenter, yCurr);
        if (rollFrac > 0.005) dctx.fillText(nextStr, xCenter, yNext);
        dctx.restore();
      };

      if (clampedInt >= 100) {
        drawReelDigit(S * 0.5, '100', '100', 0);
      } else {
        const tensNextStr = tensCurr === 9 ? '10' : String(tensCurr + 1);
        drawReelDigit(leftX, String(tensCurr), tensNextStr, tensRoll);
        drawReelDigit(rightX, String(onesCurr), String(onesNext), onesRoll);
      }

      // Shade extruded digits across spherical curvature so bright center recedes into deep burgundy rim
      dctx.globalCompositeOperation = 'source-atop';
      const sphereShade = dctx.createRadialGradient(S * 0.44, S * 0.38, S * 0.06, S * 0.50, S * 0.52, S * 0.58);
      if (isGreyGlitch) {
        sphereShade.addColorStop(0, '#ffffff');
        sphereShade.addColorStop(0.52, '#edf4ff');
        sphereShade.addColorStop(0.82, '#aebed8');
        sphereShade.addColorStop(1, '#4d5c76');
      } else {
        sphereShade.addColorStop(0, '#ffffff');
        sphereShade.addColorStop(0.42, overexposure > 0.3 ? '#ffe8f4' : '#ffd8ec');
        sphereShade.addColorStop(0.76, '#ff6cb8');
        sphereShade.addColorStop(0.94, '#a81058');
        sphereShade.addColorStop(1, '#38031c');
      }
      dctx.fillStyle = sphereShade;
      dctx.fillRect(0, 0, S, S);
      dctx.restore();
    };

    // Maps flat digitCanvas onto 3D bulging spherical dome with refractive subsurface bloom + fisheye curvature
    const blitSphericalBulgeDigits = (targetCtx, cx, cy, innerR, pressureAmt) => {
      const S = 260;
      const slices = 34;
      const srcSliceW = S / slices;

      const drawCurvedSlices = (scaleMult) => {
        const destRadiusX = innerR * (1.05 + pressureAmt * 0.06) * scaleMult;
        const destRadiusY = innerR * (1.08 + pressureAmt * 0.08) * scaleMult;
        for (let i = 0; i < slices; i += 1) {
          const u0 = (i / slices) * 2 - 1;
          const u1 = ((i + 1) / slices) * 2 - 1;
          const d0 = Math.sign(u0) * Math.pow(Math.abs(u0), 0.66);
          const d1 = Math.sign(u1) * Math.pow(Math.abs(u1), 0.66);
          const uMid = (d0 + d1) * 0.5;
          const chordY = Math.sqrt(Math.max(0.04, 1 - uMid * uMid * 0.92));
          const vScale = (0.58 + 0.56 * chordY) * (1 + pressureAmt * 0.06);
          const dx = cx + d0 * destRadiusX;
          const dw = Math.max(1, (d1 - d0) * destRadiusX + 0.65);
          const dh = destRadiusY * 2 * vScale;
          const dy = cy - dh * 0.5 + innerR * 0.025;
          targetCtx.drawImage(digitCanvas, i * srcSliceW, 0, srcSliceW + 0.5, S, dx, dy, dw, dh);
        }
      };

      // Soft inner spherical refraction bloom pass + crisp 3D fisheye pass
      targetCtx.save();
      targetCtx.globalCompositeOperation = 'screen';
      targetCtx.globalAlpha *= 0.34;
      drawCurvedSlices(1.045);
      targetCtx.restore();

      drawCurvedSlices(1.0);
    };

    // Authentic ZZZ 3D spherical glass/liquid core with curved meniscus horizon, spherical dome highlights & rotating 10-spike ring
    const drawLiquidWaveOrb = (targetCtx, cx, cy, radius, pctFloat, flags) => {
      const {
        isGreyGlitch = false,
        rotSec = 0,
        pressure = 0,
        punch = 0,
        splash = 0,
        opacity = 1,
        overexposure = 0,
        subLabel = '',
        simpleMini = false,
      } = flags || {};

      const pctVal = Math.floor(pctFloat);
      const swell = 1 + pressure * 0.042 + overexposure * 0.04;
      const r = radius * swell;
      const shakeAmt = isGreyGlitch ? r * 0.055 : (punch * r * 0.02 + (pctFloat >= 68 ? r * 0.01 : 0));
      const jx = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0;
      const jy = shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt * 0.72 : 0;

      targetCtx.save();
      targetCtx.globalAlpha = opacity;
      targetCtx.translate(jx, jy);

      // 1. Soft atmospheric dark halo + focused core bloom behind the orb
      if (!simpleMini && !isGreyGlitch) {
        const darkRingR = r * 2.1;
        const darkHalo = targetCtx.createRadialGradient(cx, cy, r * 0.92, cx, cy, darkRingR);
        darkHalo.addColorStop(0, 'transparent');
        darkHalo.addColorStop(0.28, 'rgba(18, 1, 10, 0.72)');
        darkHalo.addColorStop(0.62, 'rgba(5, 0, 3, 0.90)');
        darkHalo.addColorStop(1, 'transparent');
        targetCtx.fillStyle = darkHalo;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, darkRingR, 0, Math.PI * 2);
        targetCtx.fill();
      }

      const bloomR = r * (1.46 + overexposure * 0.5);
      const bloom = targetCtx.createRadialGradient(cx, cy, r * 0.22, cx, cy, bloomR);
      if (isGreyGlitch) {
        bloom.addColorStop(0, 'rgba(244, 248, 255, 0.85)');
        bloom.addColorStop(0.45, 'rgba(176, 192, 216, 0.34)');
        bloom.addColorStop(1, 'transparent');
      } else {
        bloom.addColorStop(0, `rgba(255, 46, 147, ${(0.84 + overexposure * 0.14).toFixed(2)})`);
        bloom.addColorStop(0.48, 'rgba(148, 8, 72, 0.54)');
        bloom.addColorStop(0.80, 'rgba(38, 2, 20, 0.32)');
        bloom.addColorStop(1, 'transparent');
      }
      targetCtx.fillStyle = bloom;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, bloomR, 0, Math.PI * 2);
      targetCtx.fill();

      // 2. Canonical ZZZ 10-spike hollow rotating ring bezel
      drawInGameSpikedBezel(targetCtx, cx, cy, r, rotSec * (0.58 + pressure * 0.55), isGreyGlitch, pressure);

      // 3. Inner 3D glass sphere vessel + deep upper dome + curved liquid meniscus
      const innerR = r * 0.915;
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, innerR, 0, Math.PI * 2);
      targetCtx.clip();

      const glassBg = targetCtx.createRadialGradient(cx - innerR * 0.20, cy - innerR * 0.28, innerR * 0.06, cx, cy, innerR);
      if (isGreyGlitch) {
        glassBg.addColorStop(0, '#5f6c82');
        glassBg.addColorStop(0.65, '#2b3342');
        glassBg.addColorStop(1, '#12161f');
      } else {
        glassBg.addColorStop(0, '#38021d');
        glassBg.addColorStop(0.56, '#14000a');
        glassBg.addColorStop(1, '#040002');
      }
      targetCtx.fillStyle = glassBg;
      targetCtx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

      // Keep curved liquid meniscus visibly splitting upper dark dome and bright lower sphere up until 99.2% surge
      const visualFill = pctFloat >= 99.2
        ? 0.88
        : (0.38 + Math.pow(Math.max(0, Math.min(1, pctFloat / 100)), 1.25) * 0.32);
      const waterY = cy + innerR - visualFill * (innerR * 2);
      const ampBase = innerR * (0.044 + splash * 0.058) * (visualFill >= 0.86 ? 0.32 : 1);

      // Back translucent liquid wave curving across sphere belly
      targetCtx.beginPath();
      targetCtx.moveTo(cx - innerR - 4, cy + innerR + 4);
      for (let x = cx - innerR - 4; x <= cx + innerR + 4; x += Math.max(3, innerR * 0.08)) {
        const dx = (x - cx) / innerR;
        const meniscusBow = (1 - dx * dx) * innerR * 0.065;
        const wy = waterY + meniscusBow + Math.sin(dx * 3.1 - rotSec * 3.8) * ampBase * 0.85;
        targetCtx.lineTo(x, wy);
      }
      targetCtx.lineTo(cx + innerR + 4, cy + innerR + 4);
      targetCtx.closePath();
      targetCtx.fillStyle = isGreyGlitch ? 'rgba(130, 145, 168, 0.68)' : 'rgba(108, 6, 54, 0.90)';
      targetCtx.fill();

      // Front spherical liquid volume with 3D offset radial highlight
      targetCtx.beginPath();
      const crestPts = [];
      targetCtx.moveTo(cx - innerR - 4, cy + innerR + 4);
      for (let x = cx - innerR - 4; x <= cx + innerR + 4; x += Math.max(2.5, innerR * 0.06)) {
        const dx = (x - cx) / innerR;
        const meniscusBow = (1 - dx * dx) * innerR * 0.068;
        const wy = waterY
          + meniscusBow
          + Math.sin(dx * 3.5 + rotSec * 4.6) * ampBase
          + Math.cos(dx * 2.1 - rotSec * 2.4) * ampBase * 0.32;
        crestPts.push([x, wy]);
        targetCtx.lineTo(x, wy);
      }
      targetCtx.lineTo(cx + innerR + 4, cy + innerR + 4);
      targetCtx.closePath();
      const liqGrad = targetCtx.createRadialGradient(
        cx - innerR * 0.14,
        cy + innerR * 0.18,
        innerR * 0.06,
        cx,
        cy + innerR * 0.06,
        innerR * 1.06,
      );
      if (isGreyGlitch) {
        liqGrad.addColorStop(0, '#eef5ff');
        liqGrad.addColorStop(0.55, '#95a6bf');
        liqGrad.addColorStop(1, '#323c4d');
      } else {
        liqGrad.addColorStop(0, '#ff5ca8');
        liqGrad.addColorStop(0.46, '#b80d5e');
        liqGrad.addColorStop(0.84, '#4a0425');
        liqGrad.addColorStop(1, '#18000b');
      }
      targetCtx.fillStyle = liqGrad;
      targetCtx.fill();

      // Luminous curved meniscus rim catching top glass light
      if (crestPts.length > 1) {
        targetCtx.beginPath();
        targetCtx.moveTo(crestPts[0][0], crestPts[0][1]);
        for (let i = 1; i < crestPts.length; i += 1) {
          targetCtx.lineTo(crestPts[i][0], crestPts[i][1]);
        }
        targetCtx.strokeStyle = isGreyGlitch ? 'rgba(255, 255, 255, 0.90)' : 'rgba(255, 168, 214, 0.92)';
        targetCtx.lineWidth = Math.max(1.4, r * 0.022);
        targetCtx.shadowColor = isGreyGlitch ? '#ffffff' : YK.hot;
        targetCtx.shadowBlur = 10;
        targetCtx.stroke();
        targetCtx.shadowBlur = 0;
      }

      if (!simpleMini) {
        for (let bi = 0; bi < BUBBLES.length; bi += 1) {
          const b = BUBBLES[bi];
          const byProg = ((rotSec * b.speed + b.ph) % 1);
          const bx = cx + (b.xSeed * 2 - 1) * innerR * 0.72 + Math.sin(rotSec * 3.6 + b.ph) * innerR * 0.04;
          const by = cy + innerR - byProg * Math.max(6, cy + innerR - waterY);
          if (by > waterY + 4) {
            targetCtx.fillStyle = `rgba(255, 110, 182, ${(0.45 * (1 - byProg)).toFixed(2)})`;
            targetCtx.beginPath();
            targetCtx.arc(bx, by, Math.max(1, innerR * b.size * 0.8), 0, Math.PI * 2);
            targetCtx.fill();
          }
        }
      }

      // 4. 3D spherical fisheye odometer digits suspended inside liquid/glass volume
      if (simpleMini) {
        targetCtx.font = `900 ${Math.round(r * (pctVal >= 100 ? 0.92 : 1.18))}px "Bahnschrift", "Arial Black", "Segoe UI", sans-serif`;
        targetCtx.textAlign = 'center';
        targetCtx.textBaseline = 'middle';
        targetCtx.shadowColor = '#e8197a';
        targetCtx.shadowBlur = 10;
        targetCtx.fillStyle = YK.core;
        targetCtx.fillText(String(pctVal).padStart(2, '0'), cx, cy + r * 0.03);
      } else {
        renderOdometerDigitsToCanvas(pctFloat, isGreyGlitch, overexposure);
        blitSphericalBulgeDigits(targetCtx, cx, cy, innerR, pressure + overexposure * 0.45);
      }

      // 5. Deep 3D spherical limb darkening + glossy glass dome specular + inner Fresnel rim
      const rimShade = targetCtx.createRadialGradient(
        cx - innerR * 0.12,
        cy - innerR * 0.14,
        innerR * 0.34,
        cx,
        cy,
        innerR,
      );
      rimShade.addColorStop(0, 'transparent');
      rimShade.addColorStop(0.56, 'transparent');
      rimShade.addColorStop(0.76, isGreyGlitch ? 'rgba(28, 36, 48, 0.40)' : 'rgba(42, 2, 22, 0.46)');
      rimShade.addColorStop(0.90, isGreyGlitch ? 'rgba(14, 18, 28, 0.78)' : 'rgba(16, 1, 9, 0.82)');
      rimShade.addColorStop(0.97, isGreyGlitch ? 'rgba(8, 12, 18, 0.92)' : 'rgba(6, 0, 3, 0.95)');
      rimShade.addColorStop(1, isGreyGlitch ? 'rgba(4, 6, 10, 0.96)' : 'rgba(3, 0, 2, 0.98)');
      targetCtx.fillStyle = rimShade;
      targetCtx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

      // Top-left elliptical 3D glass dome highlight
      targetCtx.save();
      targetCtx.translate(cx - innerR * 0.30, cy - innerR * 0.40);
      targetCtx.rotate(-0.48);
      const specGrad = targetCtx.createRadialGradient(0, 0, 1, 0, 0, innerR * 0.44);
      specGrad.addColorStop(0, isGreyGlitch ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 224, 240, 0.32)');
      specGrad.addColorStop(0.6, isGreyGlitch ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 118, 188, 0.08)');
      specGrad.addColorStop(1, 'transparent');
      targetCtx.fillStyle = specGrad;
      targetCtx.scale(1.35, 0.56);
      targetCtx.beginPath();
      targetCtx.arc(0, 0, innerR * 0.38, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();

      // Subtle bottom-right bounce sheen + inner Fresnel ring inside glass wall
      const bounceGrad = targetCtx.createRadialGradient(
        cx + innerR * 0.42,
        cy + innerR * 0.46,
        innerR * 0.04,
        cx + innerR * 0.42,
        cy + innerR * 0.46,
        innerR * 0.52,
      );
      bounceGrad.addColorStop(0, isGreyGlitch ? 'rgba(220, 232, 255, 0.14)' : 'rgba(255, 116, 184, 0.18)');
      bounceGrad.addColorStop(1, 'transparent');
      targetCtx.fillStyle = bounceGrad;
      targetCtx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

      const fresnelGrad = targetCtx.createLinearGradient(cx - innerR, cy - innerR, cx + innerR, cy + innerR);
      fresnelGrad.addColorStop(0, isGreyGlitch ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 198, 228, 0.40)');
      fresnelGrad.addColorStop(0.45, 'rgba(255, 76, 162, 0.10)');
      fresnelGrad.addColorStop(1, isGreyGlitch ? 'rgba(200, 218, 245, 0.24)' : 'rgba(255, 76, 162, 0.26)');
      targetCtx.strokeStyle = fresnelGrad;
      targetCtx.lineWidth = Math.max(1.4, innerR * 0.024);
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, innerR * 0.965, 0, Math.PI * 2);
      targetCtx.stroke();

      targetCtx.restore(); // end inner sphere clip

      if (subLabel && !simpleMini) {
        targetCtx.save();
        targetCtx.font = `800 ${Math.max(8, Math.round(sh * 0.042))}px "Segoe UI", "Cascadia Code", sans-serif`;
        targetCtx.textAlign = 'center';
        targetCtx.lineWidth = 2.6;
        targetCtx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
        targetCtx.strokeText(subLabel, cx, sh * 0.93);
        targetCtx.shadowColor = isGreyGlitch ? '#ffffff' : YK.main;
        targetCtx.shadowBlur = 8;
        targetCtx.fillStyle = isGreyGlitch ? '#e8f1ff' : '#ffe0f0';
        targetCtx.fillText(subLabel, cx, sh * 0.93);
        targetCtx.restore();
      }

      targetCtx.restore();
    };

    const drawOrbStage = (nowMs, vx, vy, vw, vh, cyTop, cH) => {
      const orbElapsed = nowMs - stageStartMs;
      const rotSec = orbElapsed * 0.001;

      if (!bootVoiceTriggered && orbElapsed >= 260) {
        bootVoiceTriggered = true;
        const vVol = Math.min(1, Math.max(0, prefs.volume / 100));
        if (vVol > 0) {
          try {
            youkaiBootVoiceAudio = new Audio('/assets/voice/youkai-boot-hack.wav');
            youkaiBootVoiceAudio.volume = vVol;
            youkaiBootVoiceAudio.play().catch(() => {});
          } catch {}
        }
      }

      // Continuous float percentage progression so units digit rolls downward smoothly without popping!
      let pctFloat = 0;
      let progressU = 0;
      if (orbElapsed < 950) {
        const u1 = orbElapsed / 950;
        if (u1 < 0.36) pctFloat = (u1 / 0.36) * 58;
        else pctFloat = 58 + ((u1 - 0.36) / 0.64) * 3.9;
        progressU = 0.25 * u1;
      } else if (orbElapsed < 3350) {
        const u2 = (orbElapsed - 950) / 2400;
        if (u2 < 0.38) pctFloat = 61.9 + (u2 / 0.38) * 5.2;
        else pctFloat = 67.1 + ((u2 - 0.38) / 0.62) * 26.9;
        progressU = 0.25 + 0.53 * u2;
      } else if (orbElapsed < 4250) {
        const u3 = (orbElapsed - 3350) / 900;
        pctFloat = 94 + u3 * 6;
        progressU = 0.78 + 0.22 * u3;
      } else {
        pctFloat = 100;
        progressU = 1;
      }

      const pctVal = Math.min(100, Math.floor(pctFloat));
      if (pctVal !== prevPctVal) {
        prevPctVal = pctVal;
        pctChangeMs = nowMs;
        waveSplash = Math.min(1.4, waveSplash + 0.75);
        rippleWaves.push({ bornMs: nowMs });
        if (pctVal === 63 && !glitch63Played) {
          glitch63Played = true;
          playYoukaiBootTone('glitch', 63);
        } else if (pctVal === 100 && !climaxSfxPlayed) {
          climaxSfxPlayed = true;
          playYoukaiBootTone('climax', 100);
        } else if (orbElapsed < 4250) {
          playYoukaiBootTone('tick', pctVal);
        }
      }

      displayLiquidPct += (pctFloat - displayLiquidPct) * 0.22;
      waveSplash *= 0.92;

      const punch = Math.max(0, 1 - (nowMs - pctChangeMs) / 145);
      // Intentional ZZZ sync-flickers ("thi thoảng màn hình chớp tắt" like rec2 3.75s, 8.00s, 13.00s):
      const inEyeBlink1 = orbElapsed >= 1480 && orbElapsed < 1610;
      const inEyeBlink2 = orbElapsed >= 3720 && orbElapsed < 3840;
      const isGreyGlitch = (pctVal === 63) || (orbElapsed >= 1450 && orbElapsed < 1480);
      if (inEyeBlink1 && !syncBlink1Played) {
        syncBlink1Played = true;
        playYoukaiBootTone('glitch', 61);
      }
      if (inEyeBlink2 && !syncBlink2Played) {
        syncBlink2Played = true;
        playYoukaiBootTone('glitch', 97);
      }

      const pressure = Math.min(1.15, 0.22 + punch * 0.45 + (pctFloat >= 61 ? (pctFloat - 60) / 60 : 0) * 0.65);
      const hudPct = 36 + progressU * 40;
      const stageTitle = orbElapsed < 950
        ? 'CRACKING HUB NODE... [0x61F0_A8]'
        : pctVal < 100
          ? `YOUKAI.OS // ACCESS OVERRIDE ${pctVal}%`
          : 'YOUKAI.OS // INSTALLATION COMPLETE';
      setHudPct(hudPct, stageTitle);

      const inClimaxBurst = orbElapsed >= 4250;
      const macroU = orbElapsed >= 3350 && orbElapsed < 4250 ? (orbElapsed - 3350) / 900 : 0;
      const overexposure = inClimaxBurst ? 1 : macroU * 0.78;

      if (!inClimaxBurst) {
        if (sctx) {
          const scx = sw * 0.5;
          const scy = sh * 0.5;
          sctx.save();
          sctx.clearRect(0, 0, sw, sh);

          const bg = sctx.createRadialGradient(scx, scy, sh * 0.08, scx, scy, sw * 0.65);
          bg.addColorStop(0, isGreyGlitch ? '#2c3340' : macroU > 0 ? '#4c0426' : '#34021a');
          bg.addColorStop(0.50, YK.dark);
          bg.addColorStop(1, YK.void);
          sctx.fillStyle = bg;
          sctx.fillRect(0, 0, sw, sh);

          for (let si = 0; si < SMOKE_PUFFS.length; si += 1) {
            const sp = SMOKE_PUFFS[si];
            const sx = scx + sp.ax * sw + Math.sin(rotSec * sp.speed + sp.ph) * sw * 0.06;
            const sy = scy + sp.ay * sh + Math.cos(rotSec * sp.speed * 0.8 + sp.ph) * sh * 0.08;
            const sr = sw * sp.rx;
            const sg = sctx.createRadialGradient(sx, sy, sr * 0.08, sx, sy, sr);
            if (sp.dark) {
              sg.addColorStop(0, 'rgba(5, 0, 3, 0.74)');
              sg.addColorStop(1, 'transparent');
            } else {
              sg.addColorStop(0, isGreyGlitch ? 'rgba(165, 180, 205, 0.14)' : `rgba(190, 12, 98, ${(0.18 + macroU * 0.16).toFixed(2)})`);
              sg.addColorStop(1, 'transparent');
            }
            sctx.fillStyle = sg;
            sctx.beginPath();
            sctx.arc(sx, sy, sr, 0, Math.PI * 2);
            sctx.fill();
          }

          if (inEyeBlink1 || inEyeBlink2) {
            // Predatory mid-load Youkai Eye breach flicker (unified lethal eye aesthetic!)
            const eyeR = sh * (inEyeBlink2 ? 0.42 : 0.34);
            sctx.fillStyle = inEyeBlink2 ? 'rgba(56, 3, 28, 0.62)' : 'rgba(10, 0, 5, 0.78)';
            sctx.fillRect(0, 0, sw, sh);
            drawLethalYoukaiEye(sctx, scx, scy, eyeR, 0.75, rotSec * 2.2, 0.7);
          } else if (orbElapsed < 950) {
            // Beat 1 (0..950ms): Surrounding multi-CRT monitors scrolling Black & Youkai Magenta-Crimson code + Laptop + Center + Right synced orbs!
            const zoomU = orbElapsed < 620 ? 0 : (orbElapsed - 620) / 330;
            const zoomEase = zoomU * zoomU * (3 - 2 * zoomU);
            const wallAlpha = Math.max(0, 1 - zoomEase * 1.25);

            if (wallAlpha > 0.02) {
              sctx.save();
              sctx.globalAlpha = wallAlpha;
              const bgTvs = [
                { x: 0.01, y: 0.02, w: 0.25, h: 0.34, off: 2, spd: 4.5, title: 'ERR // ROOT_OVERRIDE' },
                { x: 0.27, y: 0.02, w: 0.22, h: 0.28, off: 6, spd: 5.0, title: 'NODE // [0x61F0_A8]' },
                { x: 0.51, y: 0.02, w: 0.22, h: 0.28, off: 11, spd: 4.2, title: '404 // UNKNOWN_AI' },
                { x: 0.74, y: 0.02, w: 0.25, h: 0.34, off: 4, spd: 5.4, title: 'BREACH // KERNEL' },
              ];
              for (let ti = 0; ti < bgTvs.length; ti += 1) {
                const tv = bgTvs[ti];
                drawFairyStyleCodeWindow(sctx, tv.x * sw, tv.y * sh, tv.w * sw, tv.h * sh, rotSec * tv.spd * 4.2, tv, orbElapsed, true, true);
              }

              const drawMonitorCard = (mx, my, mw, mh) => {
                sctx.fillStyle = YK.void;
                sctx.fillRect(mx, my, mw, mh);
                sctx.strokeStyle = 'rgba(255, 46, 147, 0.72)';
                sctx.lineWidth = 1.6;
                sctx.strokeRect(mx, my, mw, mh);
                drawLiquidWaveOrb(sctx, mx + mw * 0.5, my + mh * 0.5, Math.min(mw, mh) * 0.34, pctFloat, {
                  rotSec,
                  pressure: pressure * 0.5,
                  simpleMini: true,
                });
              };
              drawMonitorCard(sw * 0.02 - zoomEase * sw * 0.18, sh * 0.48, sw * 0.23, sh * 0.44);
              drawMonitorCard(sw * 0.76 + zoomEase * sw * 0.18, sh * 0.32, sw * 0.23, sh * 0.54);
              sctx.restore();
            }

            const monW = sw * (0.39 + zoomEase * 0.61);
            const monH = sh * (0.64 + zoomEase * 0.36);
            if (zoomEase < 0.94) {
              sctx.save();
              sctx.fillStyle = `rgba(10, 0, 5, ${(0.94 * (1 - zoomEase)).toFixed(2)})`;
              sctx.fillRect(scx - monW * 0.5, scy - monH * 0.48, monW, monH);
              sctx.strokeStyle = `rgba(255, 46, 147, ${(0.82 * (1 - zoomEase)).toFixed(2)})`;
              sctx.lineWidth = 2;
              sctx.strokeRect(scx - monW * 0.5, scy - monH * 0.48, monW, monH);
              sctx.restore();
            }

            const rCur = sh * (0.245 + (0.475 - 0.245) * zoomEase);
            drawLiquidWaveOrb(sctx, scx, scy, rCur, pctFloat, {
              rotSec,
              pressure,
              punch,
              splash: waveSplash,
              subLabel: `Access override progress: ${pctVal}%...`,
            });
          } else {
            // Beat 2 & 3: Giant screen-filling magenta-crimson 3D orb (rCur ~ 47.5%->65% of frame height!)
            const rCur = sh * (0.475 + macroU * 0.175);

            drawLiquidWaveOrb(sctx, scx, scy, rCur, pctFloat, {
              isGreyGlitch,
              rotSec,
              pressure,
              punch,
              splash: waveSplash,
              overexposure,
              subLabel: pctVal >= 100
                ? 'Installation complete!'
                : `Access override progress: ${pctVal}%...`,
            });

            // Authentic curved jagged VHS signal tear across 63% (matching rec2_hd_800_glitch.jpg!)
            if (pctVal === 63) {
              const tearU = Math.max(0, Math.min(1, (pctFloat - 63) / 1));
              const tearX = sw * (0.22 + tearU * 0.45);
              sctx.save();
              sctx.beginPath();
              sctx.moveTo(0, 0);
              for (let y = 0; y <= sh; y += sh * 0.08) {
                const jOff = Math.sin(y * 0.09 + orbElapsed * 0.04) * sw * 0.09;
                sctx.lineTo(tearX + jOff, y);
              }
              sctx.lineTo(0, sh);
              sctx.closePath();
              sctx.fillStyle = 'rgba(240, 246, 255, 0.18)';
              sctx.fill();
              for (let s = 0; s < 6; s += 1) {
                sctx.fillStyle = s % 2 === 0 ? 'rgba(255, 255, 255, 0.28)' : 'rgba(22, 26, 36, 0.34)';
                sctx.fillRect(0, Math.random() * sh, sw, Math.max(2, sh * 0.025));
              }
              sctx.restore();
            }
          }
          sctx.restore();
        }

        const enterAlpha = Math.min(1, orbElapsed / 140);
        compositeCrtTelevision(vx, cyTop, vw, cH, nowMs, overexposure + ((inEyeBlink1 || inEyeBlink2) ? 0.35 : 0), enterAlpha);
        drawLetterboxBars(vx, vy, vw, vh);
      } else {
        // Beat 4 (4250ms..4950ms): 3-beat murky CRT implosion -> dark shatter & Youkai Eye breach via compositeCrtTelevision -> smoky tunnel transition
        const burstU = Math.min(1, (orbElapsed - 4250) / 700);

        if (burstU < 0.82) {
          if (sctx) {
            const scx = sw * 0.5;
            const scy = sh * 0.5;
            sctx.save();
            sctx.clearRect(0, 0, sw, sh);

            if (burstU < 0.16) {
              // 4A: Sudden dark implosion pinch & converging veins on sctx
              const impU = burstU / 0.16;
              const shake = Math.sin(burstU * 90) * (6 * impU);
              sctx.translate(shake, -shake * 0.6);
              sctx.fillStyle = '#060003';
              sctx.fillRect(-16, -16, sw + 32, sh + 32);

              const shrinkR = sh * (0.34 * (1 - impU * 0.65));
              const impGlow = sctx.createRadialGradient(scx, scy, 2, scx, scy, shrinkR * 1.4);
              impGlow.addColorStop(0, '#c42472');
              impGlow.addColorStop(0.5, '#5e0a34');
              impGlow.addColorStop(1, 'transparent');
              sctx.fillStyle = impGlow;
              sctx.beginPath();
              sctx.arc(scx, scy, shrinkR * 1.4, 0, Math.PI * 2);
              sctx.fill();

              sctx.strokeStyle = 'rgba(140, 22, 80, 0.56)';
              sctx.lineWidth = 1.6;
              for (let ri = 0; ri < 18; ri += 1) {
                const ang = (ri * Math.PI * 2) / 18;
                const d0 = sw * (0.58 - impU * 0.42);
                const d1 = shrinkR * 0.4;
                sctx.beginPath();
                sctx.moveTo(scx + Math.cos(ang) * d0, scy + Math.sin(ang) * d0);
                sctx.lineTo(scx + Math.cos(ang) * d1, scy + Math.sin(ang) * d1);
                sctx.stroke();
              }
            } else {
              // 4B: Dark murky detonation + smoke + shrapnel shards + Youkai Eye (routed cleanly through CRT TV filter!)
              const detU = (burstU - 0.16) / 0.66;
              const impactEase = 1 - Math.pow(1 - Math.min(1, detU * 1.45), 3);
              const camShake = (1 - detU) * 11;
              const sx = Math.sin(orbElapsed * 0.19) * camShake;
              const sy = Math.cos(orbElapsed * 0.23) * camShake * 0.78;
              sctx.translate(sx, sy);

              const bgDet = sctx.createRadialGradient(scx, scy, sh * 0.05, scx, scy, sw * 0.78);
              bgDet.addColorStop(0, '#240212');
              bgDet.addColorStop(0.45, '#0c0006');
              bgDet.addColorStop(1, '#030002');
              sctx.fillStyle = bgDet;
              sctx.fillRect(-20, -20, sw + 40, sh + 40);

              for (let si = 0; si < SMOKE_PUFFS.length; si += 1) {
                const sp = SMOKE_PUFFS[si];
                const smx = scx + sp.ax * sw + Math.sin(rotSec * sp.speed + sp.ph) * sw * 0.06;
                const smy = scy + sp.ay * sh + Math.cos(rotSec * sp.speed * 0.8 + sp.ph) * sh * 0.08;
                const smr = sw * sp.rx;
                const sg = sctx.createRadialGradient(smx, smy, smr * 0.08, smx, smy, smr);
                sg.addColorStop(0, sp.dark ? 'rgba(5, 0, 3, 0.78)' : 'rgba(120, 12, 64, 0.14)');
                sg.addColorStop(1, 'transparent');
                sctx.fillStyle = sg;
                sctx.beginPath();
                sctx.arc(smx, smy, smr, 0, Math.PI * 2);
                sctx.fill();
              }

              // Muted dark shatter rays
              for (let ri = 0; ri < 14; ri += 1) {
                const ang = (ri * Math.PI * 2) / 14 + (ri % 2) * 0.08;
                const rayW = (0.015 + (ri % 3) * 0.008) * (1 - detU * 0.55);
                sctx.fillStyle = ri % 2 === 0 ? 'rgba(110, 12, 60, 0.16)' : 'rgba(14, 1, 8, 0.45)';
                sctx.beginPath();
                sctx.moveTo(scx, scy);
                sctx.lineTo(scx + Math.cos(ang - rayW) * sw * 0.9, scy + Math.sin(ang - rayW) * sw * 0.9);
                sctx.lineTo(scx + Math.cos(ang + rayW) * sw * 0.9, scy + Math.sin(ang + rayW) * sw * 0.9);
                sctx.closePath();
                sctx.fill();
              }

              // Dark muted shockwave rings (no blinding bright neon dashed ring)
              const swSpecs = [
                { r: sw * (0.08 + detU * 0.86), w: Math.max(1.5, sh * 0.020 * (1 - detU)), col: 'rgba(158, 22, 86, 0.42)' },
                { r: sw * (0.04 + detU * 0.70), w: Math.max(1.8, sh * 0.028 * (1 - detU * 0.85)), col: 'rgba(8, 0, 4, 0.82)' },
              ];
              for (let wi = 0; wi < swSpecs.length; wi += 1) {
                const swi = swSpecs[wi];
                sctx.strokeStyle = swi.col;
                sctx.lineWidth = swi.w;
                sctx.beginPath();
                sctx.arc(scx, scy, swi.r, 0, Math.PI * 2);
                sctx.stroke();
              }

              // 22 dark triangular glass shrapnel shards flying outward
              for (let si = 0; si < 22; si += 1) {
                const ang = si * ((Math.PI * 2) / 22) + (si % 3) * 0.14;
                const speedMult = 0.65 + (si % 5) * 0.22;
                const dist = sh * 0.18 + sw * 0.54 * detU * speedMult;
                const px = scx + Math.cos(ang) * dist;
                const py = scy + Math.sin(ang) * dist;
                const sz = sh * (0.032 + (si % 4) * 0.014) * (1 - detU * 0.3);
                const selfRot = ang + detU * (si % 2 === 0 ? 5.2 : -4.6);

                sctx.save();
                sctx.translate(px, py);
                sctx.rotate(selfRot);
                sctx.beginPath();
                sctx.moveTo(sz * 1.4, 0);
                sctx.lineTo(-sz * 0.7, -sz * 0.55);
                sctx.lineTo(-sz * 0.4, sz * 0.62);
                sctx.closePath();
                sctx.fillStyle = '#100108';
                sctx.fill();
                sctx.strokeStyle = 'rgba(168, 32, 98, 0.52)';
                sctx.lineWidth = 1.6;
                sctx.stroke();
                sctx.restore();
              }

              // Youkai Eye rendered directly in sceneCanvas for authentic dark CRT look matching mid-orb blink
              const eyeR = sh * (0.16 + impactEase * 0.25);
              drawLethalYoukaiEye(sctx, scx, scy, eyeR, detU, (1 - impactEase) * 1.85, 1 - detU * 0.72);
            }

            sctx.restore();
          }

          compositeCrtTelevision(vx, cyTop, vw, cH, nowMs, 0.16, 1);
          drawLetterboxBars(vx, vy, vw, vh);
        } else {
          // 4C (0.82..1.00): Subdued smoky-plum tunnel surge into 6.24s wireframe
          const cx = vx + vw * 0.5;
          const cyMid = vy + vh * 0.5;
          const flashU = (burstU - 0.82) / 0.18;
          const fg = ctx.createRadialGradient(cx, cyMid, vh * 0.06, cx, cyMid, vw * 0.85);
          fg.addColorStop(0, '#dfd0d9');
          fg.addColorStop(0.55, '#8c1650');
          fg.addColorStop(1, '#1e0210');
          ctx.fillStyle = fg;
          ctx.globalAlpha = Math.min(1, 0.35 + flashU * 0.65);
          ctx.fillRect(0, 0, cw, ch);
          ctx.globalAlpha = 1;
        }
      }

      if (orbElapsed >= ORB_DURATION_MS) {
        stage = 'seeking-burst';
        stageStartMs = nowMs;
        seekIssued = false;
      }
    };

    const drawFullFlare = (alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      const g = ctx.createRadialGradient(cw * 0.5, ch * 0.5, ch * 0.08, cw * 0.5, ch * 0.5, cw * 0.72);
      g.addColorStop(0, '#dfd0d9');
      g.addColorStop(0.55, '#9e195a');
      g.addColorStop(1, '#240212');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    };

    const frame = (nowMs) => {
      if (youkaiBootRunId !== runId || phase !== 'boot' || activePersona !== 'youkai') {
        if (youkaiBootRunId === runId) stopYoukaiBoot();
        return;
      }
      if (cw !== window.innerWidth || ch !== window.innerHeight) resizeCanvas();

      const t = Number(videoEl.currentTime) || 0;
      const baseVol = Math.min(1, Math.max(0, prefs.volume / 100));
      let videoVolFactor = 0;
      if (stage === 'video-pre') {
        if (t >= 4.10) videoVolFactor = 0;
        else if (t >= 3.92) videoVolFactor = Math.max(0, (4.10 - t) / 0.18);
        else videoVolFactor = 1;
      } else if (stage === 'flare-out' || stage === 'video-post') {
        if (t < 6.10) videoVolFactor = 0;
        else if (t < 6.26) videoVolFactor = Math.min(1, (t - 6.10) / 0.16);
        else videoVolFactor = 1;
      }
      const targetVidVol = baseVol * videoVolFactor;
      try {
        videoEl.volume = targetVidVol;
        videoEl.muted = targetVidVol <= 0.001;
      } catch {}
      if (youkaiBootVoiceAudio) {
        try { youkaiBootVoiceAudio.volume = baseVol; } catch {}
      }

      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cw, ch);

        const fit = Math.min(cw / 1600, ch / 900);
        const vw = 1600 * fit;
        const vh = 900 * fit;
        const vx = (cw - vw) * 0.5;
        const vy = (ch - vh) * 0.5;
        const cyTop = vy + vh * 0.132;
        const cH = vh - vh * 0.264;

        if (stage === 'hack-code') {
          if (!videoPreStarted && videoEl.readyState >= 1 && Math.abs((Number(videoEl.currentTime) || 0) - 0.18) > 0.05) {
            try { videoEl.currentTime = 0.18; } catch {}
          }
          drawHackCodeStage(nowMs - stageStartMs, nowMs, vx, cyTop, vw, cH, vy, vh);
          if (!videoPreStarted && (nowMs - stageStartMs) >= HACK_DURATION_MS - 30) {
            videoPreStarted = true;
            startBootVideoWithFallback(0.18);
          }
          if (nowMs - stageStartMs >= HACK_DURATION_MS) {
            stage = 'video-pre';
            stageStartMs = nowMs;
            if (!videoPreStarted) {
              videoPreStarted = true;
              startBootVideoWithFallback(0.18);
            }
          }
        } else if (stage === 'video-pre') {
          const preElapsed = nowMs - stageStartMs;
          // 120ms glowing slit cross-dissolve straight into boot.webm's 0.20s horizontal opening slit
          if (preElapsed < 120) {
            const slitA = 1 - preElapsed / 120;
            ctx.save();
            ctx.globalAlpha = slitA;
            ctx.fillStyle = YK.core;
            ctx.shadowColor = YK.hot;
            ctx.shadowBlur = 12;
            ctx.fillRect(vx + vw * 0.12, cyTop + cH * 0.495, vw * 0.76, Math.max(2, cH * 0.014));
            ctx.restore();
          }

          if (t >= 3.12 && t < 3.22) {
            ctx.save();
            ctx.fillStyle = 'rgba(255, 46, 147, 0.14)';
            ctx.fillRect(vx, cyTop + Math.random() * cH, vw, cH * 0.03);
            ctx.restore();
          }

          // Skip early popup overlays during boot.webm's own Error window flood (0.18s..2.75s); frame LOADING ERROR cleanly at 2.78s..4.28s
          const HDD_PRE_POPUPS = [
            { id: 'pre0', t0: 2.78, kind: 'alert', bigText: '404', x: 0.035, y: 0.08, w: 0.23, h: 0.28 },
            { id: 'pre1', t0: 3.02, kind: 'alert', bigText: 'UNKNOWN', x: 0.735, y: 0.14, w: 0.23, h: 0.28 },
            { id: 'pre2', t0: 3.24, kind: 'alert', bigText: '404', x: 0.71, y: 0.60, w: 0.24, h: 0.29 },
          ];
          ctx.save();
          ctx.beginPath();
          ctx.rect(vx, cyTop, vw, cH);
          ctx.clip();
          for (let pi = 0; pi < HDD_PRE_POPUPS.length; pi += 1) {
            const p = HDD_PRE_POPUPS[pi];
            if (t < p.t0) continue;
            if (!hddPopPlayed.has(p.id)) {
              hddPopPlayed.add(p.id);
              playYoukaiBootTone('pop', pi);
            }
            const popProg = Math.min(1, (t - p.t0) / 0.14);
            const fadeOut = t > 4.05 ? Math.max(0, 1 - (t - 4.05) / 0.25) : 1;
            drawHddHackPopupWindow(ctx, {
              ...p,
              x: vx + p.x * vw,
              y: cyTop + p.y * cH,
              w: p.w * vw,
              h: p.h * cH,
            }, t - p.t0, popProg, fadeOut);
          }
          ctx.restore();

          setHudPct(16 + (Math.min(T_BAR_CUTOFF_S, t) / T_BAR_CUTOFF_S) * 20, 'YOUKAI.OS // CHIẾM QUYỀN CỬA SỔ H.D.D');

          if (t >= T_BAR_CUTOFF_S) {
            try { videoEl.pause(); } catch {}
            stage = 'orb-loading';
            stageStartMs = nowMs;
            prevPctVal = -1;
            displayLiquidPct = 0;
            waveSplash = 0;
            rippleWaves.length = 0;
          }
        } else if (stage === 'orb-loading') {
          drawOrbStage(nowMs, vx, vy, vw, vh, cyTop, cH);
        } else if (stage === 'seeking-burst') {
          drawFullFlare(1);
          setHudPct(76, 'YOUKAI.OS // ĐỘT PHÁ ĐƯỜNG HẦM 3D');
          if (!seekIssued) {
            seekIssued = true;
            startBootVideoWithFallback(SAFE_SEEK_BURST_S);
          }
          const seekReady = !videoEl.seeking && (Number(videoEl.currentTime) || 0) >= 6.20 && !videoEl.paused;
          if (seekReady || (nowMs - stageStartMs) >= 700) {
            stage = 'flare-out';
            stageStartMs = nowMs;
          }
        } else if (stage === 'flare-out') {
          const fu = Math.min(1, (nowMs - stageStartMs) / FLARE_DURATION_MS);
          drawFullFlare(1 - fu);
          setHudPct(76 + fu * 2, 'H.D.D // QUYỀN KIỂM SOÁT THUỘC VỀ YOUKAI');
          if (fu >= 1) {
            stage = 'video-post';
            stageStartMs = nowMs;
          }
        } else if (stage === 'video-post') {
          const HDD_POST_POPUPS = [
            { id: 'post0', t0: 6.80, t1: 12.10, kind: 'code', x: 0.025, y: 0.16, w: 0.25, h: 0.44, off: 2, spd: 8.6 },
            { id: 'post1', t0: 7.50, t1: 11.90, kind: 'alert', bigText: '404', x: 0.74, y: 0.14, w: 0.23, h: 0.25 },
            { id: 'post2', t0: 9.10, t1: 11.70, kind: 'alert', bigText: 'UNKNOWN', x: 0.72, y: 0.56, w: 0.25, h: 0.25 },
          ];
          for (let pi = 0; pi < HDD_POST_POPUPS.length; pi += 1) {
            const p = HDD_POST_POPUPS[pi];
            if (t < p.t0 || t > p.t1 + 0.4) continue;
            if (!hddPopPlayed.has(p.id)) {
              hddPopPlayed.add(p.id);
              playYoukaiBootTone('pop', pi + 6);
            }
            const popProg = Math.min(1, (t - p.t0) / 0.14);
            const fadeOut = t > p.t1 - 0.35 ? Math.max(0, 1 - (t - (p.t1 - 0.35)) / 0.4) : 1;
            drawHddHackPopupWindow(ctx, {
              ...p,
              x: vx + p.x * vw,
              y: vy + p.y * vh,
              w: p.w * vw,
              h: p.h * vh,
            }, t - p.t0, popProg, fadeOut);
          }

          const postU = Math.min(1, Math.max(0, (t - SAFE_SEEK_BURST_S) / (12.85 - SAFE_SEEK_BURST_S)));
          setHudPct(78 + postU * 22);
          if (t >= 12.85 || videoEl.ended) {
            stopYoukaiBoot();
            setPhase('greet');
            ctx.restore();
            return;
          }
        }

        ctx.restore();
      }

      youkaiBootRaf = requestAnimationFrame(frame);
    };
    youkaiBootRaf = requestAnimationFrame(frame);
  }

  let bootFailsafe = null;
  let greetTimer = null;
  let greetAudio = null;
  let liveSpeakAudio = null;

  function stopGreetingVoice() {
    if (greetAudio) {
      try {
        greetAudio.pause();
        greetAudio.currentTime = 0;
      } catch {}
      greetAudio = null;
    }
  }

  function stopLiveSpeakAudio(clearQueue = true) {
    if (clearQueue) {
      for (const q of speakQueue) {
        if (q && q.audio) {
          try { q.audio.pause(); } catch {}
        }
      }
      speakQueue = [];
      activeSpeakReqId = 0;
    }
    if (liveSpeakAudio) {
      try {
        liveSpeakAudio.pause();
        liveSpeakAudio.currentTime = 0;
      } catch {}
      liveSpeakAudio = null;
    }
  }

  function startSpeakChunkPlayback(payload) {
    const vol = Math.min(1, Math.max(0, prefs.volume / 100));
    if (vol <= 0 || !payload || !payload.url) return;
    stopGreetingVoice();
    stopLiveSpeakAudio(false);

    activeSpeakReqId = Number(payload.reqId) || 0;
    const audio = payload.audio || new Audio(payload.url);
    liveSpeakAudio = audio;
    audio.volume = vol;
    audio.onplaying = () => {
      if (liveSpeakAudio !== audio) return;
      setTalkingState(true, 25000);
      if (
        phase === 'dock' &&
        (Number(payload.chunkIndex) || 0) === 0 &&
        payload.text &&
        !bubbleEl.dataset.richLock &&
        (bubbleEl.classList.contains('hidden') || bubbleEl.dataset.mode === 'toast' || bubbleEl.dataset.mode === 'turn')
      ) {
        openBubble('toast', `— ${payload.text}`, 10000);
      }
    };
    const finishOrNext = () => {
      if (liveSpeakAudio !== audio) return;
      liveSpeakAudio = null;
      const next = speakQueue.shift();
      if (next && prefs.tts && phase === 'dock' && dockSettled) {
        startSpeakChunkPlayback(next);
      } else {
        activeSpeakReqId = 0;
        setTalkingState(false, 0);
      }
    };
    audio.onended = finishOrNext;
    audio.onerror = finishOrNext;
    audio.play().catch(finishOrNext);
  }

  function playLiveSpeakAudio(payload) {
    if (!payload || !payload.url || !prefs.tts) return;
    if (phase === 'boot' || phase === 'greet' || !dockSettled) {
      pendingSpeakQueue.push(payload);
      if (pendingSpeakQueue.length > 16) pendingSpeakQueue.shift();
      return;
    }

    // Xếp nối tiếp vào hàng đợi nếu câu hiện tại vẫn đang phát để tránh cắt ngang giữa chừng.
    if (liveSpeakAudio && !liveSpeakAudio.ended) {
      const preAudio = new Audio(payload.url);
      preAudio.preload = 'auto';
      preAudio.volume = Math.min(1, Math.max(0, prefs.volume / 100));
      try { preAudio.load(); } catch {}
      speakQueue.push({ ...payload, audio: preAudio });
      if (speakQueue.length > 16) speakQueue.shift();
      return;
    }

    startSpeakChunkPlayback(payload);
  }

  function playGreetingVoice() {
    stopGreetingVoice();
    const vol = Math.min(1, Math.max(0, prefs.volume / 100));
    if (vol <= 0) return;

    const isYokai = activePersona === 'youkai';
    const audio = new Audio(isYokai ? '/assets/voice/youkai-greet.wav' : `/assets/voice/greet-${greetSlotByTime()}.wav`);
    greetAudio = audio;
    audio.volume = vol;
    let triedFallback = false;

    audio.addEventListener('playing', () => {
      if (greetAudio !== audio) return;
      setTalkingState(true, 12000);
      clearTimeout(greetTimer);
      const ms = Number.isFinite(audio.duration) && audio.duration > 0 ? Math.ceil(audio.duration * 1000) + 700 : 6200;
      greetTimer = setTimeout(() => {
        if (phase === 'greet') setPhase('dock');
      }, Math.min(8000, Math.max(2500, ms)));
    });
    audio.addEventListener('ended', () => {
      if (greetAudio !== audio) return;
      greetAudio = null;
      setTalkingState(false, 0);
      if (phase === 'greet') {
        clearTimeout(greetTimer);
        greetTimer = setTimeout(() => setPhase('dock'), 550);
      }
    });
    audio.addEventListener('error', () => {
      if (greetAudio !== audio) return;
      if (!triedFallback && !isYokai) {
        triedFallback = true;
        audio.src = '/assets/voice/greet.wav';
        audio.play().catch(() => {});
      } else {
        greetAudio = null;
        setTalkingState(false, 0);
      }
    });

    audio.play().catch(() => {});
  }

  function scheduleAutoBriefing() {
    if (autoBriefingDone || butlerPrefs.autoBriefing === false) return;
    autoBriefingDone = true;
    setTimeout(async () => {
      if (phase !== 'dock' || !dockSettled || !window.fairyDesktop || !window.fairyDesktop.butlerAction) return;
      if (greetAudio && !greetAudio.ended) {
        setTimeout(() => {
          window.fairyDesktop.butlerAction({ action: 'briefing-now', auto: true }).then((res) => {
            if (res && res.ok && res.quip && bubbleEl.classList.contains('hidden')) {
              openBubble('toast', res.quip, 11000);
            }
          }).catch(() => {});
        }, 2500);
        return;
      }
      try {
        const res = await window.fairyDesktop.butlerAction({ action: 'briefing-now', auto: true });
        if (res && res.ok && res.quip && bubbleEl.classList.contains('hidden')) {
          openBubble('toast', res.quip, 11000);
        }
      } catch {}
    }, 2400);
  }

  function setPhase(nextPhase) {
    clearTimeout(bootFailsafe);
    clearTimeout(greetTimer);
    clearTimeout(dockSettleTimer);
    const prevPhase = phase;
    if (prevPhase === 'greet' && nextPhase !== 'greet') {
      stopGreetingVoice();
      setTalkingState(false, 0);
    }
    phase = nextPhase;
    layerEl.dataset.phase = nextPhase;
    if (window.fairyDesktop && window.fairyDesktop.setPhase) {
      window.fairyDesktop.setPhase(nextPhase);
    }

    if (nextPhase === 'boot') {
      dockSettled = false;
      layerEl.dataset.settled = '0';
      closeBubble();
      settingsModal.classList.add('hidden');
      $('btn-skip-greet').classList.add('hidden');
      bootStageEl.classList.remove('hidden', 'is-out');
      setIgnoreMouse(false);
      startBootPlayback();
    } else if (nextPhase === 'greet') {
      stopYoukaiBoot();
      dockSettled = false;
      layerEl.dataset.settled = '0';
      try { bootVideo.pause(); } catch {}
      bootStageEl.classList.add('is-out');
      setTimeout(() => { if (phase !== 'boot') bootStageEl.classList.add('hidden'); }, 620);
      const isYokai = activePersona === 'youkai';
      if ($('greet-kicker')) $('greet-kicker').textContent = isYokai ? 'YOUKAI.OS // XÂM NHẬP HOÀN TẤT' : 'H.D.D CORE // TRỰC TUYẾN';
      if ($('greet-title-en')) {
        const titleTxt = isYokai ? 'YOUKAI OVERRIDE SYSTEM' : 'HOLLOW DEEP DIVE SYSTEM';
        $('greet-title-en').textContent = titleTxt;
        $('greet-title-en').dataset.text = titleTxt;
      }
      if ($('greet-sub')) {
        $('greet-sub').textContent = isYokai
          ? 'THỰC THỂ ĐỐI NGHỊCH THẾ HỆ III · QUYỀN KIỂM SOÁT H.D.D'
          : 'AI TỔNG HỢP ĐA NĂNG THẾ HỆ III · DESKTOP H.D.D OVERLAY';
      }
      $('greet-line').textContent = greetingByTime();
      $('btn-skip-greet').classList.remove('hidden');
      setIgnoreMouse(false);
      startMotionLoop();
      scheduleBlinkLoop();
      scheduleGlitchLoop();
      scheduleFlickerLoop();
      greetTimer = setTimeout(() => setPhase('dock'), 5200);
      playGreetingVoice();
    } else {
      stopYoukaiBoot();
      try { bootVideo.pause(); } catch {}
      $('btn-skip-greet').classList.add('hidden');
      startMotionLoop();
      scheduleBlinkLoop();
      scheduleGlitchLoop();
      scheduleFlickerLoop();
      const shouldAnimateDock = prevPhase === 'boot' || prevPhase === 'greet';
      if (shouldAnimateDock) {
        dockSettled = false;
        layerEl.dataset.settled = '0';
        setIgnoreMouse(false);
        dockSettleTimer = setTimeout(() => {
          if (phase !== 'dock') return;
          dockSettled = true;
          layerEl.dataset.settled = '1';
          bootStageEl.classList.add('hidden');
          setIgnoreMouse(true);
          syncWindowLayout();
          if (pendingSpeakQueue.length > 0) {
            const items = pendingSpeakQueue.slice();
            pendingSpeakQueue = [];
            for (const item of items) playLiveSpeakAudio(item);
          }
          scheduleAutoBriefing();
        }, 1400);
      } else {
        dockSettled = true;
        layerEl.dataset.settled = '1';
        bootStageEl.classList.add('hidden');
        setIgnoreMouse(true);
        scheduleAutoBriefing();
      }
    }
    syncWindowLayout();
  }

  async function startBootPlayback() {
    clearTimeout(bootFailsafe);
    bootBar.style.width = '0%';
    bootPct.textContent = '0%';
    bootVideo.classList.remove('hidden');
    if (!bootVideo.dataset.srcReady) {
      const canWebm = Boolean(bootVideo.canPlayType && bootVideo.canPlayType('video/webm; codecs="vp9, opus"'));
      bootVideo.src = canWebm ? '/assets/boot.webm' : '/assets/boot.mp4';
      bootVideo.dataset.srcReady = '1';
      bootVideo.load();
    } else {
      try { bootVideo.currentTime = 0; } catch {}
    }

    const vol = Math.min(1, Math.max(0, prefs.volume / 100));
    bootVideo.volume = vol;
    bootVideo.muted = vol === 0;

    if (activePersona === 'youkai') {
      try {
        bootVideo.pause();
        bootVideo.currentTime = 0;
        bootVideo.volume = 0;
      } catch {}
      bootFailsafe = setTimeout(() => { if (phase === 'boot') setPhase('greet'); }, 28000);
      startYoukaiBootOverlay(bootVideo);
      return;
    }

    stopYoukaiBoot();
    if ($('boot-top-left')) $('boot-top-left').textContent = 'H.D.D // TRÌNH TỰ KHỞI ĐỘNG';
    if ($('boot-top-right')) $('boot-top-right').innerHTML = 'FAIRY.OS <b>3.01</b>';
    if ($('boot-foot-title')) $('boot-foot-title').textContent = 'H.D.D // KHỞI ĐỘNG HỆ THỐNG';

    bootFailsafe = setTimeout(() => { if (phase === 'boot') setPhase('greet'); }, 18000);
    try {
      await bootVideo.play();
    } catch {
      bootVideo.muted = true;
      bootVideo.play().catch(() => { if (phase === 'boot') setPhase('greet'); });
    }
  }

  bootVideo.addEventListener('timeupdate', () => {
    if (activePersona === 'youkai') return;
    if (!bootVideo.duration) return;
    const pct = Math.min(100, Math.max(0, (bootVideo.currentTime / bootVideo.duration) * 100));
    bootBar.style.width = `${pct.toFixed(1)}%`;
    bootPct.textContent = `${Math.round(pct)}%`;
  });
  bootVideo.addEventListener('ended', () => { if (phase === 'boot') setPhase('greet'); });
  bootVideo.addEventListener('error', () => { if (phase === 'boot') setPhase('greet'); });

  $('btn-skip-boot').addEventListener('click', () => setPhase('greet'));
  $('btn-skip-greet').addEventListener('click', () => setPhase('dock'));
  $('screen').addEventListener('click', (e) => {
    if (phase === 'greet' && !e.target.closest('button')) setPhase('dock');
  });

  function setTalkingState(on, autoResetMs = 45000) {
    clearTimeout(talkingTimer);
    talkingActive = Boolean(on);
    layerEl.dataset.talking = talkingActive ? '1' : '0';
    if ($('b-voice-badge')) {
      $('b-voice-badge').classList.toggle('hidden', !talkingActive);
    }
    syncMoodPresentation(true);
    if (talkingActive && autoResetMs > 0) {
      talkingTimer = setTimeout(() => {
        setTalkingState(false, 0);
      }, autoResetMs);
    }
  }

  let lastToastSpoken = '';
  function openConversationToast() {
    lastInteractionAt = Date.now();
    if (!bubbleEl.classList.contains('hidden')) {
      closeBubble();
      return;
    }
    const line = liveState.dialogueQuip || QUIPS[quipIdx++ % QUIPS.length];
    openBubble('toast', line, 4500);
    playStateTransition();
    if (prefs.tts && !liveSpeakAudio && !greetAudio && line !== lastToastSpoken && window.fairyDesktop && window.fairyDesktop.speakText) {
      lastToastSpoken = line;
      window.fairyDesktop.speakText(line).catch(() => {});
    }
  }

  async function executeDoubleClickAction() {
    lastInteractionAt = Date.now();
    playStateTransition();
    const action = prefs.dblAction;
    if (action === 'instant-butler') {
      assistantMode = 'instant';
      if (window.fairyDesktop && window.fairyDesktop.butlerAction) {
        window.fairyDesktop.butlerAction({ action: 'set-assistant-mode', mode: 'instant' }).catch(() => {});
      }
      openBubble('hybrid', '— Trợ lý Tức thì H.D.D sẵn sàng. Gõ lệnh ("help", "đọc clipboard", "mở chatgpt", "pomodoro 25") hoặc bấm nút nhanh.');
      setIgnoreMouse(false);
      chatInputActive = true;
      syncWindowFocusability();
      setTimeout(() => {
        if ($('b-chat-input')) $('b-chat-input').focus();
      }, 40);
      return;
    }
    if (action === 'hybrid-chat') {
      openBubble('hybrid', liveState.dialogueQuip || '— Sẵn sàng chuyển tiếp chỉ thị thẳng vào phiên Antigravity, Master.');
      setIgnoreMouse(false);
      setTimeout(() => {
        if ($('b-chat-input')) $('b-chat-input').focus();
      }, 40);
      return;
    }

    if (action === 'toggle-bubble') {
      if (bubbleEl.classList.contains('hidden') || bubbleEl.dataset.mode !== 'usage') {
        openBubble('usage');
      } else {
        closeBubble();
      }
      return;
    }

    if (action === 'focus-chat') {
      if (window.fairyDesktop && window.fairyDesktop.triggerVoice) {
        const res = await window.fairyDesktop.triggerVoice({ mode: 'focus-chat' });
        if (res && res.ok) {
          openBubble('toast', '— Đã đưa con trỏ về khung chat Antigravity cho Master.', 3000);
        } else {
          openBubble('toast', 'Không tìm thấy cửa sổ Antigravity đang mở.', 3500);
        }
      }
      return;
    }

    // Voice Mode / Win+H toggle
    const nextTalk = !talkingActive;
    const isWinVoice = action === 'win-voice';
    setTalkingState(nextTalk);
    if (nextTalk) {
      openBubble(
        'toast',
        isWinVoice
          ? '🗣️ Đã bật Win+H nhập giọng nói vào Antigravity.'
          : '🔊 Đã bật Voice Mode trong Antigravity. Tôi đang đàm thoại cùng ngài, Master.',
        4200
      );
    } else {
      openBubble(
        'toast',
        isWinVoice ? 'Đã tạm dừng Win+H, Master.' : 'Đã tạm tắt Voice Mode, Master.',
        2800
      );
    }

    if (window.fairyDesktop && window.fairyDesktop.triggerVoice) {
      const res = await window.fairyDesktop.triggerVoice({ mode: action });
      if (nextTalk && res && !res.ok) {
        setTalkingState(false, 0);
        const hint = res.error === 'window_not_found'
          ? 'Chưa thấy cửa sổ Antigravity đang mở để bật Voice Mode.'
          : 'Không thấy nút Voice Mode qua UIA (hãy chắc chắn ô nhập chat đang trống hoặc dùng Win+H).';
        openBubble('toast', hint, 6500);
      }
    }
  }

  // ---------- Drag (Click & Hold 220ms), Poke Combo, Petting, Shake Dizzy & Radial Wheel ----------
  let lastShortClickAt = 0;
  let singleClickTimer = null;
  let pokeCount = 0;
  let lastPokeAt = 0;
  let petLastAngle = null;
  let petAngleAccum = 0;
  let petWindowStartAt = 0;
  let lastPetTriggerAt = 0;
  let shakeLastDirX = 0;
  let shakeReversals = 0;
  let shakeWindowStartAt = 0;
  let lastShakeTriggerAt = 0;

  async function handleEyeSingleTap() {
    const now = Date.now();
    pokeCount = (now - lastPokeAt < 2500) ? pokeCount + 1 : 1;
    lastPokeAt = now;
    if (pokeCount === 3 || (pokeCount >= 6 && pokeCount % 3 === 0)) {
      const count = pokeCount >= 6 ? 6 : 3;
      const res = await runButlerUiAction(
        { action: 'eye-interaction', kind: 'poke', count },
        { openToastIfClosed: true, durationMs: 6500 }
      );
      if (res?.chip) showCoreChip(res.chip, 2400);
      if (count >= 6) playStateTransition();
      return;
    }
    openConversationToast();
  }

  coreEl.addEventListener('pointerdown', (e) => {
    if (phase !== 'dock' || e.button !== 0) return;
    if (wheelOpen) closeRadialWheel();
    lastInteractionAt = Date.now();
    clearTimeout(singleClickTimer);
    if (dragState && dragState.timer) clearTimeout(dragState.timer);

    const pos = ensureDockScreenPos();
    const state = {
      id: e.pointerId,
      dx: e.screenX - pos.x,
      dy: e.screenY - pos.y,
      sx: e.screenX,
      sy: e.screenY,
      lastMoveX: e.screenX,
      moved: false,
      holdUnlocked: false,
      timer: null,
    };
    state.timer = setTimeout(() => {
      if (dragState !== state || !prefs.drag) return;
      state.holdUnlocked = true;
      layerEl.dataset.dragging = '1';
    }, HOLD_DRAG_MS);

    dragState = state;
    try { coreEl.setPointerCapture(e.pointerId); } catch {}
    setIgnoreMouse(false);
    e.preventDefault();
  });

  coreEl.addEventListener('pointermove', (e) => {
    if (phase !== 'dock') return;
    // Petting circular gesture detection when hovering over the eye without holding drag
    if (!dragState) {
      const r = coreEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const now = Date.now();
      if (dist >= 16 && dist <= 82) {
        const ang = Math.atan2(dy, dx);
        if (petLastAngle !== null && now - petWindowStartAt < 2600) {
          let delta = ang - petLastAngle;
          if (delta > Math.PI) delta -= 2 * Math.PI;
          if (delta < -Math.PI) delta += 2 * Math.PI;
          petAngleAccum += Math.abs(delta);
          if (petAngleAccum >= 4.6 && now - lastPetTriggerAt > 8000) {
            lastPetTriggerAt = now;
            petAngleAccum = 0;
            petWindowStartAt = now;
            runButlerUiAction({ action: 'eye-interaction', kind: 'pet' }, { openToastIfClosed: true, durationMs: 6500 })
              .then((res) => { if (res?.chip) showCoreChip(res.chip, 2400); })
              .catch(() => {});
          }
        } else {
          petWindowStartAt = now;
          petAngleAccum = 0;
        }
        petLastAngle = ang;
      } else {
        petLastAngle = null;
      }
      return;
    }

    if (dragState.id !== e.pointerId) return;
    if (!dragState.holdUnlocked) {
      if (Math.hypot(e.screenX - dragState.sx, e.screenY - dragState.sy) > 14) {
        clearTimeout(dragState.timer);
      }
      return;
    }
    if (!prefs.drag) return;
    if (!dragState.moved) {
      if (Math.abs(e.screenX - dragState.sx) < 3 && Math.abs(e.screenY - dragState.sy) < 3) return;
      dragState.moved = true;
    }

    // Shake gesture velocity reversal detection during drag
    const stepDx = e.screenX - (dragState.lastMoveX || e.screenX);
    dragState.lastMoveX = e.screenX;
    if (Math.abs(stepDx) >= 12) {
      const dir = stepDx > 0 ? 1 : -1;
      const now = Date.now();
      if (now - shakeWindowStartAt > 800) {
        shakeWindowStartAt = now;
        shakeReversals = 0;
      }
      if (shakeLastDirX && dir !== shakeLastDirX) {
        shakeReversals += 1;
        if (shakeReversals >= 4 && now - lastShakeTriggerAt > 10000) {
          lastShakeTriggerAt = now;
          shakeReversals = 0;
          dizzyUntil = performance.now() + 2300;
          layerEl.dataset.dizzy = '1';
          runButlerUiAction({ action: 'eye-interaction', kind: 'shake' }, { openToastIfClosed: true, durationMs: 6500 })
            .then((res) => { if (res?.chip) showCoreChip(res.chip, 2400); })
            .catch(() => {});
        }
      }
      shakeLastDirX = dir;
    }

    dockScreenPos = clampPos(e.screenX - dragState.dx, e.screenY - dragState.dy);
    syncWindowLayout();
  });

  coreEl.addEventListener('pointerleave', () => {
    petLastAngle = null;
    petAngleAccum = 0;
  });

  function finishDrag(e) {
    if (!dragState || dragState.id !== e.pointerId) return;
    clearTimeout(dragState.timer);
    const { moved, holdUnlocked } = dragState;
    dragState = null;
    layerEl.dataset.dragging = '0';

    if (e.type === 'pointercancel') {
      syncWindowLayout();
      updateMousePassthrough(e.clientX, e.clientY);
      return;
    }

    if (moved) {
      customPos = { x: dockScreenPos.x, y: dockScreenPos.y };
      writePref(KEYS.pos, customPos);
      syncWindowLayout();
    } else if (!holdUnlocked) {
      const now = performance.now();
      if (now - lastShortClickAt <= DBL_CLICK_MS) {
        lastShortClickAt = 0;
        clearTimeout(singleClickTimer);
        executeDoubleClickAction();
      } else {
        lastShortClickAt = now;
        clearTimeout(singleClickTimer);
        singleClickTimer = setTimeout(() => {
          lastShortClickAt = 0;
          handleEyeSingleTap();
        }, 280);
      }
    }
    updateMousePassthrough(e.clientX, e.clientY);
  }

  coreEl.addEventListener('pointerup', finishDrag);
  coreEl.addEventListener('pointercancel', finishDrag);
  coreEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    toggleRadialWheel();
  });

  if (radialWheelEl) {
    radialWheelEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-wheel-action]');
      if (!btn) return;
      const act = btn.dataset.wheelAction;
      closeRadialWheel();
      if (act === 'settings') {
        openSettings();
      } else if (act === 'voice') {
        executeDoubleClickAction();
      } else if (act === 'clipboard') {
        runButlerUiAction({ action: 'read-clipboard' }, { openToastIfClosed: true, durationMs: 9000 });
      } else if (act === 'pomodoro') {
        const running = Boolean(liveState.butler?.pomodoro?.active && liveState.butler?.pomodoro?.remainingSec > 0);
        runButlerUiAction({ action: running ? 'pomodoro-stop' : 'pomodoro-start', minutes: 25 }, { openToastIfClosed: true, durationMs: 7000 });
      } else if (act === 'coin') {
        const res = await runButlerUiAction({ action: 'coin-flip' }, { openToastIfClosed: true, durationMs: 7000 });
        if (res?.chip) showCoreChip(res.chip, 2400);
      } else if (act === 'persona') {
        runButlerUiAction({ action: 'set-persona', persona: 'toggle' }, { openToastIfClosed: true, durationMs: 7500 });
      }
    });
  }

  window.addEventListener('pointerdown', (e) => {
    if (wheelOpen && !e.target.closest('#radial-wheel') && !e.target.closest('#core')) {
      closeRadialWheel();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wheelOpen) closeRadialWheel();
  });

  // ---------- Drag & Drop Hollow Portal (HTML5 + Tauri Native Drop) ----------
  function setDropZoneVisual(on, label = 'THẢ VÀO H.D.D') {
    layerEl.dataset.dropzone = on ? '1' : '0';
    if (on) {
      showCoreChip(label, 2500);
      setIgnoreMouse(false);
    } else if (phase === 'dock' && bubbleEl.classList.contains('hidden') && !wheelOpen && settingsModal.classList.contains('hidden')) {
      setIgnoreMouse(true);
    }
  }

  let htmlDragDepth = 0;
  ['dragenter', 'dragover'].forEach((evName) => {
    coreEl.addEventListener(evName, (e) => {
      if (phase !== 'dock') return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      if (evName === 'dragenter') htmlDragDepth += 1;
      setDropZoneVisual(true);
    });
  });
  coreEl.addEventListener('dragleave', () => {
    htmlDragDepth = Math.max(0, htmlDragDepth - 1);
    if (htmlDragDepth === 0) setDropZoneVisual(false);
  });
  coreEl.addEventListener('drop', async (e) => {
    if (phase !== 'dock') return;
    e.preventDefault();
    htmlDragDepth = 0;
    setDropZoneVisual(false);
    const dt = e.dataTransfer;
    if (!dt) return;
    const files = Array.from(dt.files || []).map((f) => f.path).filter(Boolean);
    const uri = dt.getData('text/uri-list') || '';
    const txt = dt.getData('text/plain') || '';
    if (!files.length && !uri.trim() && !txt.trim()) return;
    const res = await runButlerUiAction({
      action: 'drop-payload',
      paths: files,
      url: uri.trim(),
      text: txt.trim(),
      conversationId: ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '',
    }, { openToastIfClosed: true, durationMs: 11000 });
    if (res?.chip) showCoreChip(res.chip, 2400);
  });

  function formatCompactTokens(num) {
    const n = Math.max(0, Number(num) || 0);
    if (n >= 1000000) return `${(n / 1000000).toFixed(n >= 10000000 ? 1 : 2).replace(/\.0+$/, '')}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '')}K`;
    return String(Math.round(n));
  }

  function formatSecMMSS(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  // ---------- Bubble & Incoming State ----------
  let lastConvSig = '';
  let lastNotesSig = '';
  function syncHybridControls() {
    if ($('btn-mode-toggle')) {
      const btn = $('btn-mode-toggle');
      btn.dataset.mode = assistantMode;
      btn.textContent = assistantMode === 'instant' ? 'TỨC THÌ' : 'AGY';
      btn.title = assistantMode === 'instant'
        ? 'Chế độ Trợ lý Tức thì (Toàn hệ thống). Bấm để về AGY'
        : `Chế độ Antigravity (${liveState.sidecarPort ? `cổng ${liveState.sidecarPort}` : 'chờ sidecar'}). Bấm để sang TỨC THÌ`;
    }
    if ($('b-chat-input')) {
      $('b-chat-input').placeholder = assistantMode === 'instant'
        ? 'Lệnh tức thì (help, đọc clipboard, mở chatgpt, pomodoro 25)...'
        : 'Gửi lệnh / chat thẳng vào Antigravity...';
    }
    if ($('btn-b-mic')) {
      $('btn-b-mic').textContent = assistantMode === 'instant' ? '📋' : '🔊';
      $('btn-b-mic').title = assistantMode === 'instant'
        ? 'Đọc ngay nội dung Clipboard bằng giọng Fairy'
        : 'Bật Voice Mode (Đàm thoại trực tiếp)';
    }

    const sel = $('b-conv-select');
    if (!sel || document.activeElement === sel) return;
    const list = Array.isArray(liveState.recentConversations) ? liveState.recentConversations : [];
    const sig = `${liveState.conversationId || ''}|${list.map((c) => `${c.id}:${c.preview}`).join('||')}`;
    if (sig === lastConvSig) return;
    lastConvSig = sig;
    sel.innerHTML = '';
    if (!list.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Chưa có phiên Antigravity';
      sel.appendChild(opt);
      return;
    }
    for (const c of list) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.preview || `${c.id.slice(0, 8)}...`;
      if (c.id === liveState.conversationId) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function renderButlerUI() {
    const b = liveState.butler || {};
    const tu = b.tokenUsage || {};
    const pomo = b.pomodoro || {};
    const notes = Array.isArray(b.pinnedNotes) ? b.pinnedNotes : [];

    bubbleEl.dataset.assistant = assistantMode;

    if ($('b-power-val')) {
      const used = formatCompactTokens(tu.todayUncached || 0);
      const budget = formatCompactTokens(tu.budgetTokens || butlerPrefs.dailyTokenBudget || 20000000);
      const pct = Number(tu.budgetPct) || 0;
      const topLabel = Array.isArray(tu.topModels) && tu.topModels[0] ? ` · ${tu.topModels[0].label}` : '';
      $('b-power-val').textContent = `${used} / ${budget} (${pct}%)${topLabel}`;
    }
    if ($('b-power-bar')) {
      const pct = Math.min(100, Math.max(0, Number(tu.budgetPct) || 0));
      $('b-power-bar').style.width = `${pct}%`;
      $('b-power-bar').dataset.level = tu.powerStatus || 'nominal';
    }

    if ($('b-hw-val')) {
      const hw = b.hardware;
      if (hw) {
        const gpuText = hw.gpu ? ` · GPU ${hw.gpu.tempC}°C (${hw.gpu.utilPct}%)` : '';
        $('b-hw-val').textContent = `CPU ${hw.cpuPct}% · RAM ${hw.ramPct}%${gpuText}`;
      } else {
        $('b-hw-val').textContent = 'Đang đo cảm biến...';
      }
    }
    if ($('b-affinity-val')) {
      const aff = b.affinity || { level: 1, title: 'Kết nối Sơ cấp', xp: 0, progressPct: 0 };
      $('b-affinity-val').textContent = `Lv.${aff.level} ${aff.title} (${aff.xp} XP)`;
      if ($('b-affinity-bar')) {
        $('b-affinity-bar').style.width = `${Math.min(100, Math.max(0, Number(aff.progressPct) || 0))}%`;
      }
    }

    if ($('b-context-row') && $('b-context-key') && $('b-context-val')) {
      if (pomo.active && pomo.remainingSec > 0) {
        $('b-context-key').textContent = 'Pomodoro';
        $('b-context-val').textContent = `⏱ ${formatSecMMSS(pomo.remainingSec)} · ${notes.length} ghi chú`;
      } else if (b.activeApp) {
        $('b-context-key').textContent = 'Đang nhìn';
        $('b-context-val').textContent = b.activeApp.label || b.activeApp.aiBrand || b.activeApp.appName || 'Desktop';
      } else {
        $('b-context-key').textContent = 'Bộ nhớ H.D.D';
        $('b-context-val').textContent = `${notes.length} ghi chú · ${b.stats?.totalSessions || 1} phiên`;
      }
    }

    if ($('btn-butler-watch')) {
      $('btn-butler-watch').dataset.on = butlerPrefs.clipboardWatch ? '1' : '0';
    }
    if ($('btn-butler-pomo')) {
      const activePomo = Boolean(pomo.active && pomo.remainingSec > 0);
      $('btn-butler-pomo').dataset.on = activePomo ? '1' : '0';
      $('btn-butler-pomo').textContent = activePomo ? `⏱ ${formatSecMMSS(pomo.remainingSec)}` : '⏱ 25p';
    }

    const notesBox = $('b-notes-box');
    if (notesBox) {
      const notesSig = notes.map((n) => `${n.id}:${n.text}`).join('|');
      if (notesSig !== lastNotesSig) {
        lastNotesSig = notesSig;
        notesBox.innerHTML = '';
        notesBox.classList.toggle('hidden', notes.length === 0);
        for (const n of notes.slice(0, 5)) {
          const chip = document.createElement('span');
          chip.className = 'fz3-note-chip';
          const lbl = document.createElement('span');
          lbl.className = 'fz3-note-text';
          lbl.textContent = `📌 ${n.text}`;
          lbl.title = n.text;
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'fz3-note-del';
          del.dataset.noteId = n.id;
          del.title = 'Xóa ghi chú';
          del.textContent = '✕';
          chip.appendChild(lbl);
          chip.appendChild(del);
          notesBox.appendChild(chip);
        }
        if (!bubbleEl.classList.contains('hidden')) syncWindowLayout();
      }
    }
  }

  function renderBubble() {
    const m = currentMood();
    $('b-status').innerHTML = `<b>${MOOD_LABELS[m] || m}${previewMood ? ' (Thử)' : ''}</b>`;
    $('b-model').textContent = liveState.modelName || 'Chưa ghi nhận';
    $('b-tool').textContent = liveState.lastToolError ? `${liveState.lastTool || 'tool'} (Lỗi)` : (liveState.lastTool || '—');
    $('b-counts').textContent = `${liveState.invocationCount || 0} lượt · ${liveState.toolCount || 0} tool`;
    if (!$('b-quip').textContent) $('b-quip').textContent = liveState.dialogueQuip || QUIPS[0];
    syncHybridControls();
    renderButlerUI();
  }

  let doneStamp = '';
  let dialogueStamp = '';
  function applyIncomingState(snap) {
    if (!snap || typeof snap !== 'object') return;
    liveState = snap;
    if (snap.butler && snap.butler.preferences) {
      butlerPrefs = { ...butlerPrefs, ...snap.butler.preferences };
      assistantMode = butlerPrefs.assistantMode === 'instant' ? 'instant' : 'antigravity';
      const nextPersona = butlerPrefs.activePersona === 'youkai' ? 'youkai' : 'fairy';
      const changedPersona = nextPersona !== activePersona;
      activePersona = nextPersona;
      if (changedPersona) {
        writePref(KEYS.persona, activePersona);
      }
      layerEl.dataset.persona = activePersona;
      mountPersonaEyeSvg(activePersona);
      syncPrefsUI();
      if (changedPersona && phase === 'boot') {
        if (activePersona === 'youkai') {
          startBootPlayback();
        } else {
          stopYoukaiBoot();
          if ($('boot-top-left')) $('boot-top-left').textContent = 'H.D.D // TRÌNH TỰ KHỞI ĐỘNG';
          if ($('boot-top-right')) $('boot-top-right').innerHTML = 'FAIRY.OS <b>3.01</b>';
          if ($('boot-foot-title')) $('boot-foot-title').textContent = 'H.D.D // KHỞI ĐỘNG HỆ THỐNG';
          try {
            if (bootVideo.paused) bootVideo.play().catch(() => {});
          } catch {}
        }
      } else if (changedPersona && phase === 'dock') {
        playStateTransition();
      }
    }
    if (snap.voiceActive) {
      lastInteractionAt = Date.now();
      if (!voiceSyncActive || !talkingActive) {
        voiceSyncActive = true;
        setTalkingState(true, 0);
      }
    } else if (voiceSyncActive) {
      voiceSyncActive = false;
      setTalkingState(false, 0);
    } else if (snap.mood === 'thinking' || snap.mood === 'working') {
      lastInteractionAt = Date.now();
      if (talkingActive) setTalkingState(false, 0);
    } else if (snap.mood === 'done') {
      lastInteractionAt = Date.now();
    }
    syncMoodPresentation(phase === 'dock');

    if (snap.dialogueQuip && `${snap.mood}|${snap.emotionMood}|${snap.dialogueQuip}` !== dialogueStamp) {
      dialogueStamp = `${snap.mood}|${snap.emotionMood}|${snap.dialogueQuip}`;
      if (!bubbleEl.dataset.richLock) $('b-quip').textContent = snap.dialogueQuip;
    }

    if (phase === 'dock' && snap.mood === 'done') {
      const stamp = String(snap.updatedAt || Date.now());
      if (stamp !== doneStamp) {
        doneStamp = stamp;
        const quip = snap.dialogueQuip || QUIPS[quipIdx++ % QUIPS.length];
        delete bubbleEl.dataset.richLock;
        openBubble('turn', quip, 9000);
      }
    }
  }

  // ---------- Settings ----------
  function syncPrefsUI() {
    document.documentElement.dataset.fz3Theme = prefs.theme === 'light' ? 'light' : 'dark';
    layerEl.dataset.drag = prefs.drag ? '1' : '0';
    layerEl.dataset.chrome = prefs.chrome ? '1' : '0';
    layerEl.dataset.rate = String(prefs.rate);
    layerEl.dataset.persona = activePersona;
    coreEl.setAttribute('aria-label', activePersona === 'youkai' ? 'Youkai' : 'Fairy');
    coreEl.classList.toggle('hidden', eyeHidden);

    if ($('btn-persona-toggle')) {
      $('btn-persona-toggle').dataset.persona = activePersona;
      $('btn-persona-toggle').textContent = activePersona === 'youkai' ? 'YOUKAI' : 'FAIRY';
    }
    if ($('wheel-persona-lbl')) {
      $('wheel-persona-lbl').textContent = activePersona === 'youkai' ? 'Fairy' : 'Youkai';
    }
    if ($('set-title-name')) {
      $('set-title-name').textContent = activePersona === 'youkai' ? 'Youkai · Corruption AI' : 'Fairy · III-Type H.D.D';
    }

    $('sw-autoboot').dataset.on = prefs.autoBoot ? '1' : '0';
    if ($('sw-startup')) $('sw-startup').dataset.on = startupEnabled ? '1' : '0';
    $('sw-drag').dataset.on = prefs.drag ? '1' : '0';
    if ($('sw-tts')) $('sw-tts').dataset.on = prefs.tts ? '1' : '0';
    if ($('sw-automute')) $('sw-automute').dataset.on = prefs.autoMute ? '1' : '0';
    if ($('sw-chrome')) $('sw-chrome').dataset.on = prefs.chrome ? '1' : '0';
    if ($('sw-briefing')) $('sw-briefing').dataset.on = butlerPrefs.autoBriefing !== false ? '1' : '0';
    if ($('sw-elec-alert')) $('sw-elec-alert').dataset.on = butlerPrefs.electricityAlerts !== false ? '1' : '0';
    if ($('sw-clipwatch')) $('sw-clipwatch').dataset.on = butlerPrefs.clipboardWatch ? '1' : '0';
    if ($('sw-app-banter')) $('sw-app-banter').dataset.on = butlerPrefs.appBanter !== false ? '1' : '0';
    if ($('sw-hw-alert')) $('sw-hw-alert').dataset.on = butlerPrefs.hardwareAlerts !== false ? '1' : '0';
    $('rng-volume').value = String(prefs.volume);
    $('vol-label').textContent = `${prefs.volume}%`;
    document.querySelectorAll('[data-persona-pick]').forEach((b) => {
      b.dataset.on = b.dataset.personaPick === activePersona ? '1' : '0';
    });
    document.querySelectorAll('[data-chatter-pick]').forEach((b) => {
      b.dataset.on = b.dataset.chatterPick === (butlerPrefs.chatterLevel || 'lively') ? '1' : '0';
    });
    document.querySelectorAll('[data-theme-pick]').forEach((b) => {
      b.dataset.on = b.dataset.themePick === prefs.theme ? '1' : '0';
    });
    document.querySelectorAll('[data-rate-pick]').forEach((b) => {
      b.dataset.on = Number(b.dataset.ratePick) === prefs.rate ? '1' : '0';
    });
    document.querySelectorAll('[data-dbl-pick]').forEach((b) => {
      b.dataset.on = b.dataset.dblPick === prefs.dblAction ? '1' : '0';
    });
    document.querySelectorAll('[data-budget-pick]').forEach((b) => {
      b.dataset.on = Number(b.dataset.budgetPick) === Number(butlerPrefs.dailyTokenBudget || 20000000) ? '1' : '0';
    });
    document.querySelectorAll('[data-preview-mood]').forEach((b) => {
      b.dataset.active = previewMood === b.dataset.previewMood ? '1' : '0';
    });
  }

  function refreshStartupPref() {
    if (!window.fairyDesktop || !window.fairyDesktop.getStartup) return;
    window.fairyDesktop.getStartup()
      .then((on) => {
        startupEnabled = Boolean(on);
        if ($('sw-startup')) $('sw-startup').dataset.on = startupEnabled ? '1' : '0';
      })
      .catch(() => {});
  }

  function openSettings() {
    closeBubble();
    refreshStartupPref();
    settingsModal.classList.remove('hidden');
    setIgnoreMouse(false);
    syncWindowLayout();
  }

  function closeSettings() {
    settingsModal.classList.add('hidden');
    if (phase === 'dock') setIgnoreMouse(true);
    syncWindowLayout();
  }

  function presentButlerResult(res, { openToastIfClosed = false, durationMs = 10000 } = {}) {
    if (!res) return;
    if (res.mood) layerEl.dataset.mood = res.mood;
    if (res.quip) {
      if (res.kind && ['briefing', 'power-report', 'git', 'memory', 'help'].includes(res.kind)) {
        bubbleEl.dataset.richLock = '1';
      } else {
        delete bubbleEl.dataset.richLock;
      }
      $('b-quip').textContent = res.quip;
      if (bubbleEl.classList.contains('hidden')) {
        if (openToastIfClosed) openBubble('toast', res.quip, durationMs);
      } else {
        syncWindowLayout();
      }
    }
    playStateTransition();
  }

  async function runButlerUiAction(req, opts = {}) {
    if (!window.fairyDesktop || !window.fairyDesktop.butlerAction) return null;
    try {
      const res = await window.fairyDesktop.butlerAction(req);
      presentButlerResult(res, opts);
      return res;
    } catch {
      return null;
    }
  }

  if ($('b-chat-input')) {
    $('b-chat-input').addEventListener('pointerdown', () => {
      chatInputActive = true;
      syncWindowFocusability();
      setTimeout(() => { if ($('b-chat-input')) $('b-chat-input').focus(); }, 20);
    });
  }

  $('btn-close-bubble').addEventListener('click', () => {
    delete bubbleEl.dataset.richLock;
    closeBubble();
  });
  if ($('btn-expand-bubble')) {
    $('btn-expand-bubble').addEventListener('click', () => {
      delete bubbleEl.dataset.richLock;
      const cur = bubbleEl.dataset.mode;
      const next = cur === 'toast' ? 'hybrid' : cur === 'hybrid' ? 'usage' : 'hybrid';
      openBubble(next);
    });
  }

  if ($('btn-mode-toggle')) {
    $('btn-mode-toggle').addEventListener('click', async () => {
      const nextMode = assistantMode === 'instant' ? 'antigravity' : 'instant';
      assistantMode = nextMode;
      delete bubbleEl.dataset.richLock;
      await runButlerUiAction({ action: 'set-assistant-mode', mode: nextMode });
      openBubble(
        bubbleEl.dataset.mode === 'usage' ? 'usage' : 'hybrid',
        nextMode === 'instant'
          ? '— Đã chuyển sang Trợ lý Tức thì (Trình duyệt / Clipboard / Lệnh nhanh). Gõ "help" để xem lệnh.'
          : '— Đã nối lại cầu Antigravity Hybrid.'
      );
      syncWindowFocusability();
    });
  }

  if ($('b-notes-box')) {
    $('b-notes-box').addEventListener('click', async (e) => {
      const delBtn = e.target.closest('[data-note-id]');
      if (!delBtn) return;
      const noteId = delBtn.dataset.noteId;
      if (noteId) await runButlerUiAction({ action: 'memory-remove-note', id: noteId });
    });
  }

  if ($('b-chat-form')) {
    $('b-chat-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('b-chat-input');
      const sendBtn = $('b-chat-send');
      const message = input ? input.value.trim() : '';
      if (!message || !window.fairyDesktop) return;

      if (assistantMode === 'instant' || message.startsWith('/')) {
        input.disabled = true;
        if (sendBtn) sendBtn.disabled = true;
        try {
          await runButlerUiAction({
            action: 'run-command-text',
            text: message,
            conversationId: ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '',
            speak: true,
          });
          input.value = '';
        } finally {
          input.disabled = false;
          if (sendBtn) sendBtn.disabled = false;
          input.focus();
        }
        return;
      }

      if (!window.fairyDesktop.hybridAction) return;
      delete bubbleEl.dataset.richLock;
      input.disabled = true;
      if (sendBtn) sendBtn.disabled = true;
      const prevMood = activeDisplayMood;
      layerEl.dataset.mood = 'thinking';
      try {
        const targetConv = ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '';
        const res = await window.fairyDesktop.hybridAction({
          action: 'send-message',
          conversationId: targetConv,
          message,
        });
        input.value = '';
        playStateTransition();
        $('b-quip').textContent = res && res.executedDirect
          ? '— Ting~ Đã gửi thẳng vào phiên Antigravity qua Plugin API.'
          : '— Đã chuyển lệnh qua Plugin Bridge. Nếu khung Fairy H.D.D chưa tải bản mới, ngài đóng/mở lại 1 lần.';
        syncWindowLayout();
      } catch {
        layerEl.dataset.mood = prevMood;
        $('b-quip').textContent = 'Không thể gửi qua Hybrid Bridge.';
      } finally {
        input.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        input.focus();
      }
    });
  }

  if ($('btn-b-mic')) {
    $('btn-b-mic').addEventListener('click', async () => {
      if (assistantMode === 'instant') {
        await runButlerUiAction({ action: 'read-clipboard' });
        return;
      }
      if (!window.fairyDesktop || !window.fairyDesktop.triggerVoice) return;
      const nextTalk = !talkingActive;
      setTalkingState(nextTalk);
      const res = await window.fairyDesktop.triggerVoice({ mode: 'voice-mode' });
      if (nextTalk && res && !res.ok) {
        setTalkingState(false, 0);
        $('b-quip').textContent = 'Không tự tìm thấy nút Voice Mode. Ngài vẫn có thể nhập ở ô Hybrid hoặc bật Win+H.';
      } else {
        $('b-quip').textContent = nextTalk
          ? '🔊 Đã bật Voice Mode trong Antigravity. Tôi đang đàm thoại cùng ngài, Master.'
          : 'Đã tạm tắt Voice Mode, Master.';
      }
    });
  }

  if ($('btn-butler-brief')) $('btn-butler-brief').addEventListener('click', () => runButlerUiAction({ action: 'briefing-now', speak: true }));
  if ($('btn-butler-clip')) $('btn-butler-clip').addEventListener('click', () => runButlerUiAction({ action: 'read-clipboard' }));
  if ($('btn-butler-watch')) $('btn-butler-watch').addEventListener('click', () => runButlerUiAction({ action: 'toggle-clipboard-watch' }));
  if ($('btn-butler-pomo')) {
    $('btn-butler-pomo').addEventListener('click', () => {
      const running = Boolean(liveState.butler?.pomodoro?.active && liveState.butler?.pomodoro?.remainingSec > 0);
      runButlerUiAction({ action: running ? 'pomodoro-stop' : 'pomodoro-start', minutes: 25 });
    });
  }
  if ($('btn-butler-folder')) $('btn-butler-folder').addEventListener('click', () => runButlerUiAction({ action: 'open-workspace' }));
  if ($('btn-butler-git')) $('btn-butler-git').addEventListener('click', () => runButlerUiAction({ action: 'git-status' }));

  if ($('b-conv-select')) {
    $('b-conv-select').addEventListener('change', async () => {
      const targetConv = $('b-conv-select').value;
      if (!targetConv || !window.fairyDesktop || !window.fairyDesktop.hybridAction) return;
      await window.fairyDesktop.hybridAction({
        action: 'switch-conversation',
        conversationId: targetConv,
      });
      $('b-quip').textContent = '— Đang yêu cầu Plugin chuyển khung chat Antigravity sang phiên đã chọn.';
    });
  }

  if ($('btn-b-newconv')) {
    $('btn-b-newconv').addEventListener('click', async () => {
      if (!window.fairyDesktop || !window.fairyDesktop.hybridAction) return;
      const input = $('b-chat-input');
      const promptMsg = input && input.value.trim() ? input.value.trim() : 'Xin chào Fairy, bắt đầu phiên làm việc mới.';
      const res = await window.fairyDesktop.hybridAction({
        action: 'new-conversation',
        message: promptMsg,
      });
      if (input && input.value.trim()) input.value = '';
      $('b-quip').textContent = res && res.executedDirect
        ? '— Ting~ Đã mở phiên hội thoại Antigravity mới qua Plugin API.'
        : '— Đã gửi yêu cầu tạo phiên mới qua Plugin Bridge.';
    });
  }
  $('btn-b-boot').addEventListener('click', () => setPhase('boot'));
  $('btn-b-greet').addEventListener('click', () => setPhase('greet'));
  $('btn-b-reset').addEventListener('click', () => {
    customPos = null;
    dockScreenPos = null;
    try { localStorage.removeItem(KEYS.pos); } catch {}
    applyDockPos(null);
  });
  $('btn-b-settings').addEventListener('click', openSettings);
  $('btn-close-settings').addEventListener('click', closeSettings);
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettings();
  });

  if ($('btn-persona-toggle')) {
    $('btn-persona-toggle').addEventListener('click', () => {
      runButlerUiAction({ action: 'set-persona', persona: 'toggle' }, { openToastIfClosed: true, durationMs: 7500 });
    });
  }
  document.querySelectorAll('[data-persona-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextP = btn.dataset.personaPick;
      runButlerUiAction({ action: 'set-persona', persona: nextP }, { openToastIfClosed: false });
    });
  });
  document.querySelectorAll('[data-chatter-pick]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextLvl = btn.dataset.chatterPick;
      butlerPrefs.chatterLevel = nextLvl;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ chatterLevel: nextLvl }).catch(() => {});
      }
    });
  });
  if ($('sw-app-banter')) {
    $('sw-app-banter').addEventListener('click', async () => {
      const next = butlerPrefs.appBanter === false;
      butlerPrefs.appBanter = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ appBanter: next }).catch(() => {});
      }
    });
  }
  if ($('sw-hw-alert')) {
    $('sw-hw-alert').addEventListener('click', async () => {
      const next = butlerPrefs.hardwareAlerts === false;
      butlerPrefs.hardwareAlerts = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ hardwareAlerts: next, eyeRestReminder: next }).catch(() => {});
      }
    });
  }
  $('sw-autoboot').addEventListener('click', () => {
    prefs.autoBoot = !prefs.autoBoot;
    writePref(KEYS.autoBoot, prefs.autoBoot);
    syncPrefsUI();
  });
  $('sw-startup').addEventListener('click', () => {
    const next = !startupEnabled;
    if (window.fairyDesktop && window.fairyDesktop.setStartup) {
      window.fairyDesktop.setStartup(next)
        .then((actual) => {
          startupEnabled = Boolean(actual);
          syncPrefsUI();
        })
        .catch(() => {});
    }
  });
  $('rng-volume').addEventListener('input', (e) => {
    prefs.volume = Math.min(100, Math.max(0, Number(e.target.value) || 0));
    writePref(KEYS.volume, prefs.volume);
    $('vol-label').textContent = `${prefs.volume}%`;
    bootVideo.volume = prefs.volume / 100;
  });
  $('sw-drag').addEventListener('click', () => {
    prefs.drag = !prefs.drag;
    writePref(KEYS.drag, prefs.drag);
    syncPrefsUI();
  });
  if ($('sw-tts')) {
    $('sw-tts').addEventListener('click', () => {
      prefs.tts = !prefs.tts;
      writePref(KEYS.tts, prefs.tts);
      if (!prefs.tts) {
        stopLiveSpeakAudio();
        setTalkingState(false, 0);
      }
      if (window.fairyDesktop && window.fairyDesktop.setTtsEnabled) {
        window.fairyDesktop.setTtsEnabled(prefs.tts);
      }
      syncPrefsUI();
    });
  }
  if ($('sw-automute')) {
    $('sw-automute').addEventListener('click', () => {
      prefs.autoMute = !prefs.autoMute;
      writePref(KEYS.autoMute, prefs.autoMute);
      if (window.fairyDesktop && window.fairyDesktop.setAutoMute) {
        window.fairyDesktop.setAutoMute(prefs.autoMute);
      }
      syncPrefsUI();
    });
  }
  if ($('sw-briefing')) {
    $('sw-briefing').addEventListener('click', async () => {
      const next = butlerPrefs.autoBriefing === false;
      butlerPrefs.autoBriefing = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ autoBriefing: next }).catch(() => {});
      }
    });
  }
  if ($('sw-elec-alert')) {
    $('sw-elec-alert').addEventListener('click', async () => {
      const next = butlerPrefs.electricityAlerts === false;
      butlerPrefs.electricityAlerts = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ electricityAlerts: next }).catch(() => {});
      }
    });
  }
  if ($('sw-clipwatch')) {
    $('sw-clipwatch').addEventListener('click', async () => {
      const next = !butlerPrefs.clipboardWatch;
      butlerPrefs.clipboardWatch = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ clipboardWatch: next }).catch(() => {});
      }
    });
  }
  document.querySelectorAll('[data-budget-pick]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = Number(btn.dataset.budgetPick);
      if (!val) return;
      butlerPrefs.dailyTokenBudget = val;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ dailyTokenBudget: val }).catch(() => {});
      }
    });
  });
  if ($('sw-chrome')) {
    $('sw-chrome').addEventListener('click', () => {
      prefs.chrome = !prefs.chrome;
      writePref(KEYS.chrome, prefs.chrome);
      syncPrefsUI();
    });
  }
  document.querySelectorAll('[data-theme-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      prefs.theme = btn.dataset.themePick;
      writePref(KEYS.theme, prefs.theme);
      syncPrefsUI();
    });
  });
  document.querySelectorAll('[data-rate-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      prefs.rate = Number(btn.dataset.ratePick) || 1;
      writePref(KEYS.rate, prefs.rate);
      syncPrefsUI();
    });
  });
  document.querySelectorAll('[data-dbl-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.dblPick;
      if (DBL_ACTIONS.includes(val)) {
        prefs.dblAction = val;
        writePref(KEYS.dblAction, prefs.dblAction);
        syncPrefsUI();
      }
    });
  });

  document.querySelectorAll('[data-preview-mood]').forEach((btn) => {
    btn.addEventListener('click', () => {
      clearTimeout(previewTimer);
      lastInteractionAt = Date.now();
      const m = btn.dataset.previewMood;
      previewMood = previewMood === m ? '' : m;
      syncPrefsUI();
      syncMoodPresentation(true);
      if (previewMood) {
        previewTimer = setTimeout(() => {
          previewMood = '';
          syncPrefsUI();
          syncMoodPresentation(true);
        }, 6000);
      }
    });
  });

  $('btn-s-reboot').addEventListener('click', () => setPhase('boot'));
  $('btn-s-resetpos').addEventListener('click', () => {
    customPos = null;
    dockScreenPos = null;
    try { localStorage.removeItem(KEYS.pos); } catch {}
    applyDockPos(null);
  });
  $('btn-s-quit').addEventListener('click', () => {
    if (window.fairyDesktop) window.fairyDesktop.quit();
  });

  function refreshDisplayBounds() {
    if (!window.fairyDesktop || !window.fairyDesktop.getDisplayBounds) return;
    window.fairyDesktop.getDisplayBounds()
      .then((b) => {
        if (b && b.width > 0 && b.height > 0) {
          displayBounds = b;
          applyDockPos(customPos);
        }
      })
      .catch(() => {});
  }

  window.addEventListener('resize', () => {
    if (!bubbleEl.classList.contains('hidden')) placeBubble();
  });

  // ---------- Electron IPC ----------
  if (window.fairyDesktop) {
    window.fairyDesktop.onState(applyIncomingState);
    if (window.fairyDesktop.onSpeak) {
      window.fairyDesktop.onSpeak(playLiveSpeakAudio);
    }
    if (window.fairyDesktop.setTtsEnabled) {
      window.fairyDesktop.setTtsEnabled(prefs.tts);
    }
    if (window.fairyDesktop.setAutoMute) {
      window.fairyDesktop.setAutoMute(prefs.autoMute);
    }
    if (window.fairyDesktop.onButlerEvent) {
      window.fairyDesktop.onButlerEvent((evt) => {
        if (!evt) return;
        presentButlerResult(evt, { openToastIfClosed: true, durationMs: 11000 });
      });
    }
    if (window.fairyDesktop.onCursor) {
      window.fairyDesktop.onCursor((pos) => {
        if (!pos || typeof pos.localX !== 'number' || typeof pos.localY !== 'number') return;
        lastGlobalCursorAt = performance.now();
        updateGaze(pos.localX, pos.localY);
      });
    }
    if (window.fairyDesktop.onFileDrag) {
      window.fairyDesktop.onFileDrag((ev) => {
        if (phase !== 'dock') return;
        const over = ev && ev.state === 'over';
        setDropZoneVisual(over, ev?.count > 1 ? `THẢ ${ev.count} TỆP` : 'THẢ VÀO H.D.D');
      });
    }
    if (window.fairyDesktop.onFileDrop) {
      window.fairyDesktop.onFileDrop(async (ev) => {
        setDropZoneVisual(false);
        const paths = Array.isArray(ev?.paths) ? ev.paths : [];
        if (phase !== 'dock' || !paths.length) return;
        const res = await runButlerUiAction({
          action: 'drop-payload',
          paths,
          conversationId: ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '',
        }, { openToastIfClosed: true, durationMs: 11000 });
        if (res?.chip) showCoreChip(res.chip, 2400);
      });
    }
    window.fairyDesktop.onCommand((cmd) => {
      if (cmd === 'replay-boot') setPhase('boot');
      else if (cmd === 'replay-greet') setPhase('greet');
      else if (cmd === 'open-settings') openSettings();
      else if (cmd === 'display-changed') refreshDisplayBounds();
      else if (cmd === 'switch-persona') {
        if (phase !== 'dock') setPhase('dock');
        runButlerUiAction({ action: 'set-persona', persona: 'toggle' }, { openToastIfClosed: true, durationMs: 7500 });
      } else if (cmd === 'reset-pos') {
        customPos = null;
        dockScreenPos = null;
        try { localStorage.removeItem(KEYS.pos); } catch {}
        applyDockPos(null);
      } else if (cmd === 'toggle-eye') {
        eyeHidden = !eyeHidden;
        if (eyeHidden) closeBubble();
        syncPrefsUI();
        syncWindowLayout();
      } else if (cmd === 'toggle-bubble') {
        if (phase !== 'dock') setPhase('dock');
        if (bubbleEl.classList.contains('hidden')) openBubble('usage');
        else closeBubble();
      } else if (cmd === 'open-instant') {
        if (phase !== 'dock') setPhase('dock');
        assistantMode = 'instant';
        runButlerUiAction({ action: 'set-assistant-mode', mode: 'instant' });
        openBubble('hybrid', '— Trợ lý Tức thì H.D.D sẵn sàng. Gõ lệnh ("help", "đọc clipboard", "mở chatgpt") hoặc bấm nút nhanh.');
        setIgnoreMouse(false);
        chatInputActive = true;
        syncWindowFocusability();
        setTimeout(() => { if ($('b-chat-input')) $('b-chat-input').focus(); }, 40);
      } else if (cmd === 'briefing-now') {
        if (phase !== 'dock') setPhase('dock');
        runButlerUiAction({ action: 'briefing-now', speak: true }, { openToastIfClosed: true, durationMs: 12000 });
      }
    });
    window.fairyDesktop.getState().then(applyIncomingState).catch(() => {});
    refreshDisplayBounds();
    refreshStartupPref();
  }

  syncPrefsUI();
  applyDockPos(customPos);
  setPhase(phase);
  if (window.fairyDesktop) window.fairyDesktop.notifyReady();
})();
