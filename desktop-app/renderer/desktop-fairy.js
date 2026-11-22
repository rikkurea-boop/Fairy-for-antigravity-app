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
  function stopYoukaiBoot() {
    youkaiBootRunId += 1;
    if (youkaiBootRaf) {
      cancelAnimationFrame(youkaiBootRaf);
      youkaiBootRaf = 0;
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

      if (kind === 'code') {
        if (value === 0) {
          fireTone('sine', 78, 54, 2.35, 0.11);
        }
        const f = 540 + ((value * 173) % 860);
        fireTone('square', f, f * 0.92, 0.042, 0.036);
      } else if (kind === 'glitch') {
        fireTone('sawtooth', 310, 88, 0.16, 0.15);
        fireTone('square', 720, 140, 0.11, 0.08, 0.03);
      } else if (kind === 'tick') {
        const baseF = 640 + Math.min(620, value * 5.8);
        fireTone('sine', baseF, baseF * 1.03, 0.06, 0.07);
        fireTone('triangle', baseF * 1.5, baseF * 1.5, 0.04, 0.03, 0.01);
      } else if (kind === 'climax') {
        fireTone('sawtooth', 220, 1180, 0.48, 0.16);
        fireTone('sine', 1320, 190, 0.55, 0.22, 0.42);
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
    let dpr = 1;
    let cw = 1280;
    let ch = 720;
    const resizeCanvas = () => {
      dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      cw = window.innerWidth || 1280;
      ch = window.innerHeight || 720;
      yCanvas.width = Math.round(cw * dpr);
      yCanvas.height = Math.round(ch * dpr);
    };
    resizeCanvas();

    const setHudPct = (pct, titleText) => {
      const clamped = Math.min(100, Math.max(0, pct));
      bootBar.style.width = `${clamped.toFixed(1)}%`;
      bootPct.textContent = `${Math.round(clamped)}%`;
      if (titleText && $('boot-foot-title') && $('boot-foot-title').textContent !== titleText) {
        $('boot-foot-title').textContent = titleText;
      }
    };

    const SAFE_SEEK_BURST_S = 6.24;
    const T_BAR_CUTOFF_S = 4.34;
    const HACK_DURATION_MS = 2700;
    const ORB_DURATION_MS = 4800;
    const FLARE_DURATION_MS = 260;

    const HACK_LINES = [
      'struct group_info *groups_alloc(int gidsetsize) {',
      '  nblocks = (gidsetsize + NGROUPS_PER_BLOCK - 1) / NGROUPS_PER_BLOCK;',
      '  group_info = kmalloc(sizeof(*group_info) + nblocks * sizeof(gid_t *), GFP_USER);',
      '  if (!group_info) return NULL; // ERR_PTR(-ENOMEM)',
      '  atomic_set(&group_info->usage, 1);',
      '  group_info->nblocks = nblocks;',
      '  for (i = 0; i < nblocks; i++) {',
      '    gid_t *b = (void *)__get_free_page(GFP_USER);',
      '    if (!b) goto out_undo_partial_alloc;',
      '    group_info->blocks[i] = b;',
      '  }',
      'out_undo_partial_alloc:',
      '  while (--i >= 0) free_page((unsigned long)group_info->blocks[i]);',
      '  System.out.println("Library(Fairy.library.path)");',
      '  System.loadLibrary("AudioProcessingAgent");',
      '>> [ERROR] FAULT AT 0x0404 :: UNKNOWN ENTITY OVERRIDE',
      '>> CRACKING HUB NODE... [NULL_PTR_BYPASS]',
      '>> INJECTING YOUKAI.OS PAYLOAD -> OVERRIDE_ROOT [0x61F0_A8]',
      '  static void hijack_hdd_kernel(void *fairy_gate) {',
      '    *(__u64 *)fairy_gate = YOUKAI_CORE_VECTOR_8;',
    ];

    const ORB_BG_CODE = [
      'group_info->nblocks = nblocks;',
      'indirect_block_pointer = 0x61F0_A8;',
      'for (i = 0; i < nblocks; i++) {',
      '  b = (void *)__get_free_page(GFP_USER);',
      'CRACKING HUB NODE... [OK]',
      'ACCESS OVERRIDE // 65.8%',
      'System.err: FAULT AT 0x0404',
      'free(fairy_firewall);',
      'System.loadLibrary("AudioProcessingAgent");',
      'out_undo_partial_alloc:',
    ];

    const COLUMNS = [
      { xFrac: 0.025, speed: 340, fontMul: 0.0155, dir: -1, layer: 0, seed: 1 },
      { xFrac: 0.215, speed: 255, fontMul: 0.0135, dir: 1, layer: 0, seed: 5 },
      { xFrac: 0.405, speed: 460, fontMul: 0.0185, dir: -1, layer: 1, seed: 9 },
      { xFrac: 0.625, speed: 300, fontMul: 0.0145, dir: 1, layer: 0, seed: 13 },
      { xFrac: 0.785, speed: 420, fontMul: 0.0175, dir: -1, layer: 1, seed: 17 },
    ];

    const ORB_PARTICLES = Array.from({ length: 36 }, (_, idx) => ({
      angle: (idx / 36) * Math.PI * 2,
      speed: 0.65 + (idx % 5) * 0.24,
      dist: 0.95 + ((idx * 17) % 100) / 100,
      tilt: (idx % 3 === 0 ? 0.58 : idx % 3 === 1 ? -0.46 : 0.72),
      size: 1.5 + (idx % 4) * 0.75,
      phase: idx * 0.73,
    }));

    let stage = 'hack-code';
    let stageStartMs = performance.now();
    let prevPctVal = -1;
    let pctChangeMs = stageStartMs;
    let lastCodeTick = -1;
    let codeBassPlayed = false;
    let climaxSfxPlayed = false;
    let glitch63Played = false;
    let glitch88Played = false;
    let videoPreStarted = false;
    let seekIssued = false;
    const shockwaves = [];

    const startBootVideoWithFallback = (targetTime) => {
      try { videoEl.currentTime = targetTime; } catch {}
      const vol = Math.min(1, Math.max(0, prefs.volume / 100));
      try {
        videoEl.volume = vol;
        videoEl.muted = vol === 0;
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

    const drawCrtTerminalBackdrop = (vx, vy, vw, vh, t, intensity = 1) => {
      const topBarH = vh * 0.075;
      const crtY = vy + topBarH;
      const crtH = vh - topBarH * 2;

      const bg = ctx.createRadialGradient(vx + vw * 0.5, vy + vh * 0.5, vh * 0.05, vx + vw * 0.5, vy + vh * 0.5, vw * 0.76);
      bg.addColorStop(0, intensity > 1.1 ? '#4a0826' : '#37071e');
      bg.addColorStop(0.55, '#19030f');
      bg.addColorStop(1, '#070105');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);

      // Horizontal CRT frame border glow lines matching ZZZ cutscene framing
      ctx.fillStyle = 'rgba(255, 198, 232, 0.68)';
      ctx.fillRect(vx + vw * 0.032, crtY, vw * 0.936, Math.max(1.5, vh * 0.0022));
      ctx.fillRect(vx + vw * 0.032, crtY + crtH, vw * 0.936, Math.max(1.5, vh * 0.0022));

      // Scrolling red/pink hack code traces on flanking monitors
      ctx.save();
      ctx.font = `600 ${Math.max(10, Math.round(vh * 0.017))}px "Cascadia Code", Consolas, monospace`;
      ctx.textAlign = 'left';
      const stepY = Math.round(vh * 0.028);
      for (let i = 0; i < ORB_BG_CODE.length; i += 1) {
        const yOff = crtY + vh * 0.1 + ((i * stepY + t * 92) % (crtH * 0.78));
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 76, 128, 0.32)' : 'rgba(255, 162, 214, 0.22)';
        ctx.fillText(ORB_BG_CODE[i], vx + vw * 0.055, yOff);
        ctx.fillText(ORB_BG_CODE[(i + 4) % ORB_BG_CODE.length], vx + vw * 0.72, yOff);
      }
      ctx.restore();

      // Fine CRT horizontal scanlines
      ctx.fillStyle = 'rgba(255, 120, 196, 0.06)';
      const step = Math.max(3, Math.round(vh / 210));
      for (let y = vy; y < vy + vh; y += step) {
        ctx.fillRect(vx, y, vw, 1);
      }
    };

    const drawConcaveStarCrown = (cx, cy, rOuter, rMid, rotRad, isGrey, strokeColor, fillColor) => {
      ctx.save();
      ctx.beginPath();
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
        if (k === 0) ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(xm, ym, x1, y1);
      }
      ctx.closePath();
      if (fillColor) {
        ctx.fillStyle = fillColor;
        ctx.fill();
      }
      if (strokeColor) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(1.8, rOuter * 0.018);
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawHackCodeStage = (elapsedMs) => {
      const u = Math.min(1, elapsedMs / HACK_DURATION_MS);
      const tSec = elapsedMs * 0.001;

      if (!codeBassPlayed) {
        codeBassPlayed = true;
        playYoukaiBootTone('code', 0);
      }
      const tickBucket = Math.floor(elapsedMs / 85);
      if (tickBucket !== lastCodeTick) {
        lastCodeTick = tickBucket;
        playYoukaiBootTone('code', tickBucket);
      }

      // Full-screen crimson-obsidian CRT terminal void
      const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.5, ch * 0.06, cw * 0.5, ch * 0.5, cw * 0.78);
      bg.addColorStop(0, '#360417');
      bg.addColorStop(0.55, '#19020b');
      bg.addColorStop(1, '#070003');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);

      // Subtle ZZZ multi-CRT monitor grid framing in the background
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 42, 98, 0.16)';
      ctx.lineWidth = Math.max(1, ch * 0.002);
      const cols = 4;
      const rows = 3;
      const pad = cw * 0.025;
      const cellW = (cw - pad * (cols + 1)) / cols;
      const cellH = (ch - pad * (rows + 1)) / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const rx = pad + c * (cellW + pad);
          const ry = pad + r * (cellH + pad);
          ctx.strokeRect(rx, ry, cellW, cellH);
        }
      }
      ctx.restore();

      // Dense scrolling vertical crimson/pink kernel + Java hack streams (2 depth layers)
      for (let pass = 0; pass < 2; pass += 1) {
        for (let ci = 0; ci < COLUMNS.length; ci += 1) {
          const col = COLUMNS[ci];
          if (col.layer !== pass) continue;
          const fontPx = Math.max(11, Math.round(ch * col.fontMul));
          const lineH = Math.round(fontPx * 1.44);
          ctx.save();
          ctx.font = `${pass === 1 ? 700 : 600} ${fontPx}px "Cascadia Code", Consolas, monospace`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const xBase = col.xFrac * cw + (u > 0.85 ? (Math.random() - 0.5) * 14 : 0);
          const scrollPx = tSec * col.speed * (1 + u * 0.55);
          const count = Math.ceil(ch / lineH) + 3;
          const startIdx = Math.floor(scrollPx / lineH);
          const offsetPx = scrollPx % lineH;

          for (let j = -1; j < count; j += 1) {
            const lineIdx = ((startIdx + j) * (col.dir < 0 ? 1 : -1) + col.seed * 7 + 10000) % HACK_LINES.length;
            const txt = HACK_LINES[lineIdx];
            const y = col.dir < 0 ? j * lineH - offsetPx : ch - (j * lineH - offsetPx) - lineH;
            if (y < -lineH || y > ch) continue;

            const isHot = ((startIdx + j + col.seed) % 9) === 0;
            const isAlert = txt.includes('ERROR') || txt.includes('NULL') || txt.includes('CRACKING') || txt.includes('OVERRIDE');
            if (isHot) {
              ctx.fillStyle = 'rgba(255, 28, 86, 0.24)';
              ctx.fillRect(xBase - 6, y - 1, cw * 0.42, lineH);
              ctx.fillStyle = '#ffe2ee';
            } else if (isAlert) {
              ctx.fillStyle = pass === 1 ? 'rgba(255, 72, 134, 0.96)' : 'rgba(255, 42, 98, 0.72)';
            } else {
              ctx.fillStyle = pass === 1 ? 'rgba(255, 44, 102, 0.88)' : 'rgba(218, 22, 74, 0.46)';
            }
            ctx.fillText(txt, xBase, y);
          }
          ctx.restore();
        }
      }

      // Flashing crimson alert boxes matching ZZZ monitor alerts ("404", "UNKNOWN", "BREACH")
      const boxCycle = Math.floor(elapsedMs / 210);
      const alertLabels = ['404', 'UNKNOWN', 'OVERRIDE // 0x61F0', 'KERNEL BREACH', 'ERROR :: H.D.D'];
      for (let b = 0; b < 3; b += 1) {
        const seed = (boxCycle + b * 37) % 100;
        if (seed < 72) {
          const bw = cw * (0.14 + ((seed % 7) * 0.02));
          const bh = ch * (0.08 + ((seed % 5) * 0.015));
          const bx = ((seed * 73 + b * 290) % 72) * 0.01 * cw + cw * 0.05;
          const by = ((seed * 41 + b * 170) % 68) * 0.01 * ch + ch * 0.1;
          const label = alertLabels[(boxCycle + b) % alertLabels.length];
          ctx.save();
          ctx.fillStyle = 'rgba(54, 4, 22, 0.86)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = 'rgba(255, 48, 106, 0.92)';
          ctx.lineWidth = Math.max(1.8, ch * 0.0028);
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillStyle = '#ff6a98';
          ctx.shadowColor = '#ff1754';
          ctx.shadowBlur = 12;
          ctx.font = `900 ${Math.round(bh * 0.42)}px "Cascadia Code", "Bahnschrift", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, bx + bw * 0.5, by + bh * 0.52);
          ctx.restore();
        }
      }

      // Central terminal intrusion header box pulsing in the center
      const pulse = 0.82 + 0.18 * Math.sin(elapsedMs * 0.018);
      const boxW = Math.min(cw * 0.52, ch * 0.88);
      const boxH = ch * 0.145;
      const boxX = (cw - boxW) * 0.5;
      const boxY = (ch - boxH) * 0.49;
      ctx.save();
      ctx.fillStyle = 'rgba(18, 2, 10, 0.88)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = `rgba(255, 58, 122, ${(0.88 * pulse).toFixed(2)})`;
      ctx.lineWidth = Math.max(2, ch * 0.0035);
      ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = '#ff467e';
      ctx.fillRect(boxX, boxY, boxW, Math.max(3, ch * 0.006));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = '#ff1a5c';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#fff0f6';
      ctx.font = `900 ${Math.round(boxH * 0.34)}px "Cascadia Code", Consolas, monospace`;
      ctx.fillText('>> YOUKAI.OS // INTRUSION PROTOCOL', cw * 0.5, boxY + boxH * 0.4);
      ctx.fillStyle = '#ff72a6';
      ctx.font = `700 ${Math.round(boxH * 0.2)}px "Cascadia Code", Consolas, monospace`;
      ctx.fillText(`INJECTING OVERRIDE PAYLOAD  ${Math.min(99, Math.round(u * 100)).toString().padStart(2, '0')}%`, cw * 0.5, boxY + boxH * 0.74);
      ctx.restore();

      // Sweeping vertical CRT scan beam + scanlines
      const scanY = (tSec * ch * 0.95) % ch;
      const beam = ctx.createLinearGradient(0, scanY - 36, 0, scanY + 36);
      beam.addColorStop(0, 'transparent');
      beam.addColorStop(0.5, 'rgba(255, 62, 128, 0.22)');
      beam.addColorStop(1, 'transparent');
      ctx.fillStyle = beam;
      ctx.fillRect(0, scanY - 36, cw, 72);

      ctx.fillStyle = 'rgba(255, 48, 108, 0.065)';
      const step = Math.max(3, Math.round(ch / 220));
      for (let y = 0; y < ch; y += step) ctx.fillRect(0, y, cw, 1);

      // End-of-stage crimson-white glitch slice tear leading smoothly into video frame 0.0s
      if (elapsedMs >= HACK_DURATION_MS - 260) {
        const gu = (elapsedMs - (HACK_DURATION_MS - 260)) / 260;
        for (let s = 0; s < 10; s += 1) {
          const sy = ((s * 97 + tickBucket * 53) % 100) * 0.01 * ch;
          const sh = ch * (0.018 + (s % 3) * 0.014);
          ctx.fillStyle = s % 2 === 0 ? `rgba(255, 58, 126, ${(0.55 + gu * 0.4).toFixed(2)})` : `rgba(255, 224, 240, ${(0.35 + gu * 0.45).toFixed(2)})`;
          ctx.fillRect(0, sy, cw, sh);
        }
        ctx.fillStyle = `rgba(14, 2, 10, ${(gu * 0.75).toFixed(2)})`;
        ctx.fillRect(0, 0, cw, ch);
      }

      setHudPct(u * 16, 'YOUKAI.OS // XÂM NHẬP LÕI H.D.D');
    };

    const drawComplexYoukaiSphere = (cx, cy, radius, pctVal, modeFlags) => {
      const {
        isGreyGlitch = false,
        isRedGlitch = false,
        rotSec = 0,
        subLabel = '',
        punch = 0,
        opacity = 1,
        drawHUDRings = true,
      } = modeFlags || {};

      const displayR = radius * (1 + punch * 0.045);
      const jitterX = (isGreyGlitch || isRedGlitch) ? (Math.random() - 0.5) * displayR * 0.09 : 0;
      const jitterY = (isGreyGlitch || isRedGlitch) ? (Math.random() - 0.5) * displayR * 0.05 : 0;

      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.translate(jitterX, jitterY);

      // Layer 1: Volumetric god-ray beams rotating behind the sphere
      if (drawHUDRings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rotSec * 0.32);
        const rayCount = 12;
        for (let i = 0; i < rayCount; i += 1) {
          const a = (i / rayCount) * Math.PI * 2;
          const spread = 0.08 + (i % 2) * 0.05;
          const rayGrad = ctx.createRadialGradient(0, 0, displayR * 0.65, 0, 0, displayR * 2.5);
          rayGrad.addColorStop(0, isGreyGlitch ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 58, 152, 0.26)');
          rayGrad.addColorStop(1, 'transparent');
          ctx.fillStyle = rayGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a - spread) * displayR * 2.5, Math.sin(a - spread) * displayR * 2.5);
          ctx.lineTo(Math.cos(a + spread) * displayR * 2.5, Math.sin(a + spread) * displayR * 2.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Layer 2: Multi-stop magenta/crimson radial bloom
      const bloom = ctx.createRadialGradient(cx, cy, displayR * 0.18, cx, cy, displayR * 2.4);
      if (isGreyGlitch) {
        bloom.addColorStop(0, 'rgba(250, 252, 255, 0.94)');
        bloom.addColorStop(0.45, 'rgba(182, 198, 224, 0.48)');
        bloom.addColorStop(1, 'transparent');
      } else {
        bloom.addColorStop(0, 'rgba(255, 132, 204, 0.96)');
        bloom.addColorStop(0.36, 'rgba(255, 38, 138, 0.72)');
        bloom.addColorStop(0.72, 'rgba(148, 12, 82, 0.28)');
        bloom.addColorStop(1, 'transparent');
      }
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(cx, cy, displayR * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Layer 3: Expanding shockwave rings triggered when percentage advances
      if (drawHUDRings) {
        for (let si = shockwaves.length - 1; si >= 0; si -= 1) {
          const sw = shockwaves[si];
          const age = (performance.now() - sw.bornMs) / 680;
          if (age >= 1) {
            shockwaves.splice(si, 1);
            continue;
          }
          const swR = displayR * (1.02 + age * 1.15);
          ctx.save();
          ctx.strokeStyle = sw.glitch
            ? `rgba(255, 255, 255, ${((1 - age) * 0.75).toFixed(2)})`
            : `rgba(255, 118, 194, ${((1 - age) * 0.65).toFixed(2)})`;
          ctx.lineWidth = Math.max(1.5, displayR * 0.025 * (1 - age));
          ctx.beginPath();
          ctx.arc(cx, cy, swR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Layer 4: Outer segmented 48-tick HUD ring + counter-rotating progress arc & brackets
      if (drawHUDRings) {
        ctx.save();
        const tickRingR = displayR * 1.48;
        const activeTicks = Math.round((pctVal / 100) * 48);
        for (let k = 0; k < 48; k += 1) {
          const a = -Math.PI / 2 + (k / 48) * Math.PI * 2 + rotSec * 0.14;
          const isLit = k <= activeTicks;
          const rIn = tickRingR * (k % 6 === 0 ? 0.93 : 0.96);
          const rOut = tickRingR * (k % 6 === 0 ? 1.04 : 1.01);
          ctx.strokeStyle = isLit
            ? (isGreyGlitch ? 'rgba(240, 248, 255, 0.92)' : 'rgba(255, 138, 206, 0.92)')
            : 'rgba(255, 84, 166, 0.22)';
          ctx.lineWidth = k % 6 === 0 ? Math.max(2, displayR * 0.018) : Math.max(1, displayR * 0.01);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
          ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
          ctx.stroke();
        }

        // Smooth neon progress arc (-90 deg -> full circle by 100%)
        const arcR = displayR * 1.33;
        ctx.strokeStyle = 'rgba(255, 86, 174, 0.22)';
        ctx.lineWidth = Math.max(2, displayR * 0.024);
        ctx.beginPath();
        ctx.arc(cx, cy, arcR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isGreyGlitch ? '#ffffff' : '#ff7ac4';
        ctx.shadowColor = isGreyGlitch ? '#ffffff' : '#ff2a92';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(cx, cy, arcR, -Math.PI / 2, -Math.PI / 2 + (Math.max(2, pctVal) / 100) * Math.PI * 2);
        ctx.stroke();

        // Counter-rotating dashed orbital arcs
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255, 186, 228, 0.55)';
        ctx.lineWidth = Math.max(1.2, displayR * 0.012);
        for (let b = 0; b < 4; b += 1) {
          const baseA = -rotSec * 0.55 + (b * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(cx, cy, displayR * 1.6, baseA - 0.16, baseA + 0.16);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Layer 5: 3D orbital plasma particles drawn into the core
      if (drawHUDRings) {
        const pull = 0.72 + 0.28 * Math.sin(rotSec * 2.2);
        for (let i = 0; i < ORB_PARTICLES.length; i += 1) {
          const p = ORB_PARTICLES[i];
          const a = p.angle + rotSec * p.speed;
          const orbR = displayR * (1.05 + p.dist * 0.68) * pull;
          const px = cx + Math.cos(a) * orbR;
          const py = cy + Math.sin(a) * orbR * Math.cos(p.tilt) + Math.sin(a * 2 + p.phase) * displayR * 0.12;
          const alpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(rotSec * 4 + p.phase));
          ctx.fillStyle = i % 4 === 0
            ? `rgba(255, 240, 250, ${alpha.toFixed(2)})`
            : `rgba(255, 92, 176, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.2, p.size * (displayR / 150)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Layer 6: ZZZ Concave 8-cusped Youkai Crown (replaces simple triangles!)
      const crownPulse = 1 + Math.sin(rotSec * 6.5) * 0.032 + punch * 0.04;
      ctx.save();
      ctx.shadowColor = isGreyGlitch ? '#e8f1ff' : '#ff2e94';
      ctx.shadowBlur = 22;
      drawConcaveStarCrown(
        cx,
        cy,
        displayR * 1.28 * crownPulse,
        displayR * 0.94,
        rotSec * 0.22 + (Math.PI / 8),
        isGreyGlitch,
        isGreyGlitch ? 'rgba(240, 246, 255, 0.95)' : '#ff9fd3',
        isGreyGlitch ? 'rgba(130, 146, 172, 0.58)' : 'rgba(255, 58, 152, 0.54)'
      );
      drawConcaveStarCrown(
        cx,
        cy,
        displayR * 1.15,
        displayR * 0.9,
        -rotSec * 0.16,
        isGreyGlitch,
        isGreyGlitch ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 198, 232, 0.65)',
        null
      );
      ctx.restore();

      // Layer 7: 3D glossy core sphere + internal spinning plasma ribbons
      const sg = ctx.createRadialGradient(
        cx - displayR * 0.16,
        cy - displayR * 0.18,
        displayR * 0.1,
        cx,
        cy,
        displayR
      );
      if (isGreyGlitch) {
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.55, '#c2ccd9');
        sg.addColorStop(0.88, '#637186');
        sg.addColorStop(1, '#2b3442');
      } else {
        sg.addColorStop(0, '#ffe3f3');
        sg.addColorStop(0.42, '#ff64b4');
        sg.addColorStop(0.82, '#c81972');
        sg.addColorStop(1, '#680a39');
      }
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy, displayR, 0, Math.PI * 2);
      ctx.fill();

      // Clipped spinning plasma arcs & fine CRT scanlines inside the sphere core
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, displayR * 0.97, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = isGreyGlitch ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 214, 240, 0.28)';
      ctx.lineWidth = Math.max(2, displayR * 0.065);
      for (let w = 0; w < 2; w += 1) {
        const wa = rotSec * (w === 0 ? 1.5 : -1.1) + w * Math.PI;
        ctx.beginPath();
        ctx.arc(cx, cy, displayR * (0.64 + w * 0.18), wa, wa + 1.45);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(32, 4, 20, 0.16)';
      const lineStep = Math.max(3, Math.round(displayR * 0.045));
      for (let sy = cy - displayR; sy <= cy + displayR; sy += lineStep) {
        ctx.fillRect(cx - displayR, sy, displayR * 2, 1);
      }
      ctx.restore();

      // Specular glass highlight arc along rim
      ctx.strokeStyle = isGreyGlitch ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 212, 238, 0.86)';
      ctx.lineWidth = Math.max(2, displayR * 0.026);
      ctx.beginPath();
      ctx.arc(cx, cy, displayR * 0.92, -0.45, 1.35);
      ctx.stroke();

      // Layer 8: Giant chromatic glowing digits inside the sphere center
      const numText = String(pctVal).padStart(2, '0');
      const digitScale = 1 + punch * 0.12;
      ctx.save();
      ctx.translate(cx, cy + displayR * 0.04);
      ctx.scale(digitScale, digitScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${Math.round(displayR * 0.96)}px "Bahnschrift", "Arial Black", "Segoe UI", sans-serif`;

      const chromaShift = (isGreyGlitch || isRedGlitch) ? displayR * 0.055 : displayR * 0.02;
      ctx.fillStyle = isGreyGlitch ? 'rgba(130, 205, 255, 0.65)' : 'rgba(255, 18, 92, 0.68)';
      ctx.fillText(numText, -chromaShift, 0);
      ctx.fillStyle = 'rgba(255, 235, 250, 0.55)';
      ctx.fillText(numText, chromaShift, 0);

      ctx.shadowColor = isGreyGlitch ? '#ffffff' : '#ff2a92';
      ctx.shadowBlur = 28;
      ctx.fillStyle = isGreyGlitch ? '#f8fbff' : '#fff6fb';
      ctx.fillText(numText, 0, 0);
      ctx.shadowBlur = 8;
      ctx.fillText(numText, 0, 0);

      // Subtle CRT scanbar cut across numbers (matches frame 14.8s in cutscene video)
      ctx.fillStyle = 'rgba(255, 62, 148, 0.14)';
      for (let sy = -displayR * 0.45; sy <= displayR * 0.45; sy += Math.max(4, Math.round(displayR * 0.07))) {
        ctx.fillRect(-displayR * 0.65, sy, displayR * 1.3, 1.2);
      }
      ctx.restore();

      // Layer 9: Telemetry subtitle mirroring ZZZ cutscene captions
      if (subLabel) {
        ctx.fillStyle = isGreyGlitch ? '#e8f1ff' : '#ffd8ed';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
        ctx.shadowBlur = 6;
        ctx.font = `700 ${Math.max(12, Math.round(displayR * 0.135))}px "Cascadia Code", Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(subLabel, cx, cy + displayR * 1.72);
      }

      ctx.restore();
    };

    const drawCrtMonitorFrame = (x, y, w, h, pctVal, rotSec, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#12030c';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255, 118, 194, 0.72)';
      ctx.lineWidth = Math.max(2, h * 0.014);
      ctx.strokeRect(x, y, w, h);

      ctx.beginPath();
      ctx.rect(x + 2, y + 2, w - 4, h - 4);
      ctx.clip();
      const grad = ctx.createRadialGradient(x + w * 0.5, y + h * 0.5, h * 0.05, x + w * 0.5, y + h * 0.5, w * 0.65);
      grad.addColorStop(0, '#5a0e36');
      grad.addColorStop(1, '#18030e');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      drawComplexYoukaiSphere(x + w * 0.5, y + h * 0.52, Math.min(w, h) * 0.25, pctVal, {
        rotSec,
        drawHUDRings: false,
      });
      ctx.restore();
    };

    const drawOrbStage = (nowMs, vx, vy, vw, vh) => {
      const orbElapsed = nowMs - stageStartMs;
      const rotSec = orbElapsed * 0.001;
      const cx = vx + vw * 0.5;
      const cy = vy + vh * 0.5;

      // Multi-phase ZZZ cutscene timing across 4800ms
      let pctVal = 0;
      let progressU = 0;
      if (orbElapsed < 1050) {
        const u1 = orbElapsed / 1050;
        if (u1 < 0.32) {
          pctVal = Math.round((u1 / 0.32) * 58);
        } else {
          pctVal = Math.min(61, 58 + Math.floor(((u1 - 0.32) / 0.68) * 4));
        }
        progressU = 0.28 * u1;
      } else if (orbElapsed < 3450) {
        const u2 = (orbElapsed - 1050) / 2400;
        if (u2 < 0.36) {
          pctVal = Math.min(67, 62 + Math.floor((u2 / 0.36) * 6));
        } else {
          pctVal = Math.min(96, 68 + Math.floor(((u2 - 0.36) / 0.64) * 29));
        }
        progressU = 0.28 + 0.52 * u2;
      } else if (orbElapsed < 4250) {
        const u3 = (orbElapsed - 3450) / 800;
        pctVal = Math.min(100, 97 + Math.floor(u3 * 4));
        progressU = 0.8 + 0.2 * u3;
      } else {
        pctVal = 100;
        progressU = 1;
      }

      if (pctVal !== prevPctVal) {
        const isGlitchTick = pctVal === 63 || pctVal === 88;
        prevPctVal = pctVal;
        pctChangeMs = nowMs;
        shockwaves.push({ bornMs: nowMs, glitch: isGlitchTick });
        if (pctVal === 63 && !glitch63Played) {
          glitch63Played = true;
          playYoukaiBootTone('glitch', 63);
        } else if (pctVal === 88 && !glitch88Played) {
          glitch88Played = true;
          playYoukaiBootTone('glitch', 88);
        } else if (pctVal === 100 && !climaxSfxPlayed) {
          climaxSfxPlayed = true;
          playYoukaiBootTone('climax', 100);
        } else if (orbElapsed < 4250) {
          playYoukaiBootTone('tick', pctVal);
        }
      }

      const punch = Math.max(0, 1 - (nowMs - pctChangeMs) / 145);
      const isGreyGlitch = pctVal === 63;
      const isRedGlitch = pctVal === 88;
      const hudPct = 36 + progressU * 40;
      const stageTitle = orbElapsed < 1050
        ? 'CRACKING HUB NODE... [0x61F0_A8]'
        : pctVal < 100
          ? `YOUKAI.OS // ACCESS OVERRIDE ${pctVal}%`
          : 'YOUKAI.OS // INSTALLATION COMPLETE';
      setHudPct(hudPct, stageTitle);

      drawCrtTerminalBackdrop(vx, vy, vw, vh, rotSec, pctVal >= 97 ? 1.2 : 1);

      if (orbElapsed < 1050) {
        // Sub-stage 2A: ZZZ Triple CRT Monitor Array (58 -> 59 -> 60 -> 61) zooming cleanly into center screen
        const zoomU = orbElapsed < 680 ? 0 : (orbElapsed - 680) / 370;
        const zoomEase = zoomU * zoomU * (3 - 2 * zoomU);
        const sideAlpha = Math.max(0, 1 - zoomEase * 1.25);

        if (sideAlpha > 0.02) {
          const sideW = vw * 0.24;
          const sideH = vh * 0.29;
          drawCrtMonitorFrame(vx + vw * 0.075 - zoomEase * vw * 0.14, cy - sideH * 0.35, sideW, sideH, pctVal, rotSec, sideAlpha * 0.84);
          drawCrtMonitorFrame(vx + vw * 0.685 + zoomEase * vw * 0.14, cy - sideH * 0.56, sideW, sideH, pctVal, rotSec, sideAlpha * 0.84);
        }

        const monW = vw * (0.31 + zoomEase * 0.69);
        const monH = vh * (0.38 + zoomEase * 0.62);
        ctx.save();
        if (zoomEase < 0.92) {
          ctx.fillStyle = `rgba(18, 3, 12, ${(0.92 * (1 - zoomEase)).toFixed(2)})`;
          ctx.fillRect(cx - monW * 0.5, cy - monH * 0.5, monW, monH);
          ctx.strokeStyle = `rgba(255, 118, 194, ${(0.82 * (1 - zoomEase)).toFixed(2)})`;
          ctx.lineWidth = Math.max(2, vh * 0.004);
          ctx.strokeRect(cx - monW * 0.5, cy - monH * 0.5, monW, monH);
        }
        const rStart = Math.min(monW, monH) * 0.27;
        const rTarget = vh * 0.218;
        const curR = rStart + (rTarget - rStart) * zoomEase;
        drawComplexYoukaiSphere(cx, cy, curR, pctVal, {
          rotSec,
          punch,
          subLabel: 'Cracking hub node...',
          drawHUDRings: zoomEase > 0.25,
        });
        ctx.restore();
      } else if (orbElapsed < 4250) {
        // Sub-stage 2B & 2C: Full multi-ring animated Youkai sphere + 63% & 88% glitches + 100% twin ghost climax
        const climaxGrowth = orbElapsed >= 3450 ? ((orbElapsed - 3450) / 800) * 0.15 : 0;
        const sphereR = vh * 0.22 * (1 + climaxGrowth);
        const subTxt = pctVal === 63
          ? 'KERNEL FAULT // FORCING ROOT OVERRIDE...'
          : pctVal < 100
            ? 'Access override progress: 65.8%...'
            : 'Installation complete!';

        if (pctVal >= 98) {
          const ghostAlpha = pctVal === 100 ? 0.38 : 0.24;
          drawComplexYoukaiSphere(cx - vw * 0.28, cy + vh * 0.02, sphereR * 0.66, 100, {
            rotSec: -rotSec,
            opacity: ghostAlpha,
            drawHUDRings: false,
          });
          drawComplexYoukaiSphere(cx + vw * 0.28, cy + vh * 0.02, sphereR * 0.66, 100, {
            rotSec: -rotSec,
            opacity: ghostAlpha,
            drawHUDRings: false,
          });
        }

        drawComplexYoukaiSphere(cx, cy, sphereR, pctVal, {
          isGreyGlitch,
          isRedGlitch,
          rotSec,
          subLabel: subTxt,
          punch,
          drawHUDRings: true,
        });

        if (isGreyGlitch || isRedGlitch) {
          for (let s = 0; s < 6; s += 1) {
            ctx.fillStyle = isGreyGlitch
              ? 'rgba(255, 255, 255, 0.26)'
              : 'rgba(255, 24, 96, 0.28)';
            ctx.fillRect(0, Math.random() * ch, cw, Math.max(4, ch * (0.015 + Math.random() * 0.028)));
          }
        }
      } else {
        // Sub-stage 2D (4250ms..4800ms): Blinding vertical pink-white light column eruption + 8-spike Youkai eye flash
        const burstU = Math.min(1, (orbElapsed - 4250) / 550);
        const colW = vw * (0.3 + burstU * 0.95);
        const colGrad = ctx.createLinearGradient(cx - colW * 0.5, 0, cx + colW * 0.5, 0);
        colGrad.addColorStop(0, 'transparent');
        colGrad.addColorStop(0.2, `rgba(255, 48, 146, ${(0.82 + burstU * 0.18).toFixed(2)})`);
        colGrad.addColorStop(0.5, '#ffffff');
        colGrad.addColorStop(0.8, `rgba(255, 48, 146, ${(0.82 + burstU * 0.18).toFixed(2)})`);
        colGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = colGrad;
        ctx.fillRect(0, 0, cw, ch);

        if (burstU >= 0.35 && burstU <= 0.88) {
          const eyeU = (burstU - 0.35) / 0.53;
          const eyeAlpha = Math.sin(eyeU * Math.PI) * 0.9;
          const eyeR = vh * (0.23 + eyeU * 0.11);
          ctx.save();
          ctx.globalAlpha = Math.max(0, eyeAlpha);
          drawConcaveStarCrown(cx, cy, eyeR * 1.42, eyeR * 0.96, 0.18, false, '#ff52a8', 'rgba(255, 42, 138, 0.55)');
          ctx.fillStyle = '#fff5fb';
          ctx.beginPath();
          ctx.arc(cx, cy, eyeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#a82268';
          ctx.beginPath();
          ctx.arc(cx, cy, eyeR * 0.44, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const whiteOut = Math.max(0, (burstU - 0.68) / 0.32);
        if (whiteOut > 0) {
          ctx.fillStyle = `rgba(255, 224, 242, ${Math.min(1, whiteOut).toFixed(2)})`;
          ctx.fillRect(0, 0, cw, ch);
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
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.55, '#ffd4ec');
      g.addColorStop(1, '#ff74b8');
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
      try {
        // Silence Fairy's voice narration between orb approach and seek jump so Youkai stays autonomous
        const muteVideoAudio = stage === 'hack-code' || stage === 'orb-loading' || stage === 'seeking-burst' || t < 6.45;
        videoEl.volume = muteVideoAudio ? 0 : baseVol;
      } catch {}

      if (ctx) {
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cw, ch);

        const fit = Math.min(cw / 1600, ch / 900);
        const vw = 1600 * fit;
        const vh = 900 * fit;
        const vx = (cw - vw) * 0.5;
        const vy = (ch - vh) * 0.5;

        if (stage === 'hack-code') {
          drawHackCodeStage(nowMs - stageStartMs);
          if (nowMs - stageStartMs >= HACK_DURATION_MS) {
            stage = 'video-pre';
            stageStartMs = nowMs;
            if (!videoPreStarted) {
              videoPreStarted = true;
              startBootVideoWithFallback(0);
            }
          }
        } else if (stage === 'video-pre') {
          if (t < 1.75) {
            // Subtle fading side code ribbons bridging Stage 0 cleanly into Fairy's counter scene
            const edgeAlpha = 0.38 * (1 - t / 1.75);
            ctx.save();
            ctx.globalAlpha = Math.max(0, edgeAlpha);
            ctx.fillStyle = '#ff3878';
            ctx.font = `600 ${Math.max(10, Math.round(vh * 0.017))}px "Cascadia Code", Consolas, monospace`;
            for (let i = 0; i < 6; i += 1) {
              ctx.fillText(HACK_LINES[(i * 2) % HACK_LINES.length], vx + vw * 0.03, vy + vh * (0.18 + i * 0.1));
            }
            ctx.restore();
          }

          if (t >= 3.08 && t < 3.92) {
            // Bold Youkai ERROR box inside Fairy's OS error dialog
            const fade = t < 3.18 ? (t - 3.08) / 0.1 : t > 3.8 ? (3.92 - t) / 0.12 : 1;
            const ew = vw * 0.28;
            const eh = vh * 0.18;
            const ex = vx + (vw - ew) * 0.5;
            const ey = vy + (vh - eh) * 0.53;
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, fade));
            ctx.fillStyle = 'rgba(32, 6, 20, 0.94)';
            ctx.fillRect(ex, ey, ew, eh);
            ctx.strokeStyle = 'rgba(255, 118, 194, 0.85)';
            ctx.lineWidth = Math.max(2, vh * 0.004);
            ctx.strokeRect(ex, ey, ew, eh);
            ctx.fillStyle = '#ffeaf6';
            ctx.shadowColor = '#ff3488';
            ctx.shadowBlur = 18;
            ctx.font = `900 ${Math.round(eh * 0.62)}px "Impact", "Arial Black", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('ERROR', ex + ew * 0.5, ey + eh * 0.53);
            ctx.restore();
          }

          setHudPct(16 + (Math.min(T_BAR_CUTOFF_S, t) / T_BAR_CUTOFF_S) * 20, 'YOUKAI.OS // CHIẾM QUYỀN CỬA SỔ H.D.D');

          // Hard cutoff strictly BEFORE Fairy's H.D.D. SYSTEM bar appears (4.50s..6.18s)
          if (t >= T_BAR_CUTOFF_S) {
            try { videoEl.pause(); } catch {}
            stage = 'orb-loading';
            stageStartMs = nowMs;
            prevPctVal = -1;
            shockwaves.length = 0;
          }
        } else if (stage === 'orb-loading') {
          drawOrbStage(nowMs, vx, vy, vw, vh);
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

    const audio = new Audio(`/assets/voice/greet-${greetSlotByTime()}.wav`);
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
      if (!triedFallback) {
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
      if (activePersona === 'youkai' && window.fairyDesktop && window.fairyDesktop.speakText && prefs.tts) {
        window.fairyDesktop.speakText(greetingByTime()).catch(() => {});
      } else {
        playGreetingVoice();
      }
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
