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
  const HOT_RELOAD_PARAM = new URLSearchParams(window.location.search).get('hot') === '1';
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
    return `<!-- SPDX-License-Identifier: Apache-2.0 Adapted from Fairy-DSH, Copyright 2026 Chengzhibense. --><svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-1 -1 162 162"><defs><linearGradient id="${uid}-outer-grad" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#4053f0"/><stop offset=".54" stop-color="#3045dc"/><stop offset="1" stop-color="#3d50c8"/></linearGradient><radialGradient id="${uid}-sclera-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="56" color-interpolation="linearRGB"><stop offset=".82" stop-color="#ffffff" stop-opacity="0"/><stop offset=".864" stop-color="#ffffff" stop-opacity=".22"/><stop offset=".875" stop-color="#ffffff" stop-opacity=".28"/><stop offset=".89" stop-color="#ffffff" stop-opacity=".19"/><stop offset=".91" stop-color="#ffffff" stop-opacity=".11"/><stop offset=".94" stop-color="#ffffff" stop-opacity=".07"/><stop offset=".96" stop-color="#ffffff" stop-opacity=".035"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-outer-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="79" color-interpolation="linearRGB"><stop offset=".80" stop-color="#c9f8ff" stop-opacity="0"/><stop offset=".84" stop-color="#c9f8ff" stop-opacity=".10"/><stop offset=".868" stop-color="#c9f8ff" stop-opacity=".28"/><stop offset=".90" stop-color="#c9f8ff" stop-opacity=".18"/><stop offset=".95" stop-color="#c9f8ff" stop-opacity=".06"/><stop offset=".99" stop-color="#c9f8ff" stop-opacity=".02"/><stop offset="1" stop-color="#c9f8ff" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-hl-halo" gradientUnits="userSpaceOnUse" cx="98" cy="100.5" r="18" color-interpolation="linearRGB"><stop offset=".53" stop-color="#f5f8fd" stop-opacity="0"/><stop offset=".56" stop-color="#f5f8fd" stop-opacity=".16"/><stop offset=".611" stop-color="#f5f8fd" stop-opacity=".43"/><stop offset=".72" stop-color="#f5f8fd" stop-opacity=".19"/><stop offset=".77" stop-color="#f5f8fd" stop-opacity=".12"/><stop offset=".83" stop-color="#f5f8fd" stop-opacity=".055"/><stop offset=".89" stop-color="#f5f8fd" stop-opacity=".02"/><stop offset=".96" stop-color="#f5f8fd" stop-opacity=".004"/><stop offset="1" stop-color="#f5f8fd" stop-opacity="0"/></radialGradient><pattern id="${uid}-lines" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#c9f8ff" opacity=".055"/></pattern><filter id="${uid}-interference" x="-30%" y="0%" width="160%" height="100%" filterRes="96 72" color-interpolation-filters="sRGB"><feTurbulence class="fz3-noise-el" type="fractalNoise" baseFrequency=".012 .72" numOctaves="1" seed="1" result="noise"/><feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 0 0 .5  0 0 0 1 0" result="horizontal-noise"/><feDisplacementMap class="fz3-displace-el" in="SourceGraphic" in2="horizontal-noise" scale="5" xChannelSelector="R" yChannelSelector="B"/></filter><clipPath id="${uid}-disc-clip"><circle cx="80" cy="80" r="67"/></clipPath><clipPath id="${uid}-lid-clip"><circle cx="80" cy="80" r="56"/></clipPath><clipPath id="${uid}-sclera-clip"><circle cx="80" cy="80" r="47.8"/></clipPath><clipPath id="${uid}-slice-1"><rect x="2" y="12" width="156" height="25"/></clipPath><clipPath id="${uid}-slice-2"><rect x="2" y="37" width="156" height="28"/></clipPath><clipPath id="${uid}-slice-3"><rect x="2" y="65" width="156" height="26"/></clipPath><clipPath id="${uid}-slice-4"><rect x="2" y="91" width="156" height="30"/></clipPath><clipPath id="${uid}-slice-5"><rect x="2" y="121" width="156" height="27"/></clipPath></defs><g class="fz3-p-body"><circle cx="80" cy="80" r="79" fill="url(#${uid}-outer-halo)"/><g class="fz3-signal" data-uid="${uid}"><g id="${uid}-image" class="fz3-image"><circle cx="80" cy="80" r="68" fill="none" stroke="#dceaff" stroke-width="1.8"/><circle class="fz3-outer-disc" cx="80" cy="80" r="68" fill="url(#${uid}-outer-grad)" stroke="#f2fbff" stroke-width="1.2"/><g class="fz3-p-corners" clip-path="url(#${uid}-disc-clip)" fill="#1f2573"><circle cx="80" cy="80" r="51.75"/><rect x="37" y="37" width="86" height="86" rx="2" transform="rotate(3 80 80)"/></g><g class="fz3-eye-socket"><g class="fz3-p-sclera"><circle cx="80" cy="80" r="48" fill="#eef0f5"/><circle cx="80" cy="80" r="56" fill="url(#${uid}-sclera-halo)"/><circle cx="80" cy="80" r="48" fill="none" stroke="#ffffff" stroke-width=".8" stroke-opacity=".16"/></g><g class="fz3-p-eyeball-clip" clip-path="url(#${uid}-sclera-clip)"><g class="fz3-p-eyeball"><g class="fz3-p-iris-outer"><circle cx="80" cy="80" r="33" fill="#9daee0"/></g><g class="fz3-p-iris-blue"><circle cx="80" cy="80" r="24.15" fill="#eef0f5"/><circle cx="80" cy="80" r="23.5" fill="#2f74c9"/></g><g class="fz3-p-pupil"><circle cx="80" cy="80" r="16.6" fill="none" stroke="#f5f8fd" stroke-width=".1"/><circle cx="80" cy="80" r="16" fill="#2e2f78"/></g><g class="fz3-p-highlight"><circle cx="98" cy="100.5" r="18" fill="url(#${uid}-hl-halo)"/><circle cx="98" cy="100.5" r="11" fill="#f5f8fd"/></g></g></g><g class="fz3-lid-cover" clip-path="url(#${uid}-lid-clip)"><path class="fz3-lid-upper" d="M20 60 Q80 90 140 60 V-40 H20 Z" fill="#1f2573" style="transform:translateY(-90px)"/><path class="fz3-lid-lower" d="M20 112 Q80 100 140 112 V180 H20 Z" fill="#1f2573" style="transform:translateY(90px)"/></g></g><circle class="fz3-eye-flicker" cx="80" cy="80" r="68.6" fill="#ffffff" pointer-events="none"/><g clip-path="url(#${uid}-disc-clip)" opacity=".42"><rect x="12" y="10" width="136" height="146" fill="url(#${uid}-lines)"/></g></g><g class="fz3-glitch-blocks"><use href="#${uid}-image" class="fz3-glitch-1" clip-path="url(#${uid}-slice-1)"/><use href="#${uid}-image" class="fz3-glitch-2" clip-path="url(#${uid}-slice-2)"/><use href="#${uid}-image" class="fz3-glitch-3" clip-path="url(#${uid}-slice-3)"/><use href="#${uid}-image" class="fz3-glitch-4" clip-path="url(#${uid}-slice-4)"/><use href="#${uid}-image" class="fz3-glitch-5" clip-path="url(#${uid}-slice-5)"/></g></g></g></svg>`;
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
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-1 -1 162 162"><defs><linearGradient id="${uid}-outer-grad" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#9e205e"/><stop offset=".54" stop-color="#7c1547"/><stop offset="1" stop-color="#570b31"/></linearGradient><radialGradient id="${uid}-sclera-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="56" color-interpolation="linearRGB"><stop offset=".80" stop-color="#ffb8dc" stop-opacity="0"/><stop offset=".865" stop-color="#ff9cd0" stop-opacity=".30"/><stop offset=".91" stop-color="#ff80c4" stop-opacity=".16"/><stop offset="1" stop-color="#ff80c4" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-outer-halo" gradientUnits="userSpaceOnUse" cx="80" cy="80" r="79" color-interpolation="linearRGB"><stop offset=".78" stop-color="#ff80c4" stop-opacity="0"/><stop offset=".868" stop-color="#ff9ed2" stop-opacity=".34"/><stop offset=".94" stop-color="#ff5ca8" stop-opacity=".10"/><stop offset="1" stop-color="#ff5ca8" stop-opacity="0"/></radialGradient><radialGradient id="${uid}-hl-halo" gradientUnits="userSpaceOnUse" cx="98" cy="100.5" r="18" color-interpolation="linearRGB"><stop offset=".52" stop-color="#fff4fa" stop-opacity="0"/><stop offset=".61" stop-color="#fff4fa" stop-opacity=".46"/><stop offset=".78" stop-color="#ffcce7" stop-opacity=".16"/><stop offset="1" stop-color="#fff4fa" stop-opacity="0"/></radialGradient><pattern id="${uid}-lines" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#ffc4e2" opacity=".07"/></pattern><filter id="${uid}-interference" x="-30%" y="0%" width="160%" height="100%" filterRes="96 72" color-interpolation-filters="sRGB"><feTurbulence class="fz3-noise-el" type="fractalNoise" baseFrequency=".012 .72" numOctaves="1" seed="1" result="noise"/><feColorMatrix in="noise" type="matrix" values="1 0 0 0 0  0 0 0 0 .25  0 0 1 0 .6  0 0 0 1 0" result="horizontal-noise"/><feDisplacementMap class="fz3-displace-el" in="SourceGraphic" in2="horizontal-noise" scale="5" xChannelSelector="R" yChannelSelector="B"/></filter><clipPath id="${uid}-disc-clip"><circle cx="80" cy="80" r="67"/></clipPath><clipPath id="${uid}-lid-clip"><circle cx="80" cy="80" r="56"/></clipPath><clipPath id="${uid}-sclera-clip"><circle cx="80" cy="80" r="47.3"/></clipPath><clipPath id="${uid}-slice-1"><rect x="2" y="12" width="156" height="25"/></clipPath><clipPath id="${uid}-slice-2"><rect x="2" y="37" width="156" height="28"/></clipPath><clipPath id="${uid}-slice-3"><rect x="2" y="65" width="156" height="26"/></clipPath><clipPath id="${uid}-slice-4"><rect x="2" y="91" width="156" height="30"/></clipPath><clipPath id="${uid}-slice-5"><rect x="2" y="121" width="156" height="27"/></clipPath></defs><g class="fz3-p-body"><circle cx="80" cy="80" r="79" fill="url(#${uid}-outer-halo)"/><g class="fz3-signal" data-uid="${uid}"><g id="${uid}-image" class="fz3-image"><circle cx="80" cy="80" r="68" fill="none" stroke="#ff9cd0" stroke-width="1.8"/><circle class="fz3-outer-disc" cx="80" cy="80" r="68" fill="url(#${uid}-outer-grad)" stroke="#ffc7e6" stroke-width="1.4"/><g class="fz3-p-corners" clip-path="url(#${uid}-disc-clip)"><circle cx="80" cy="80" r="51" fill="#3d0b22"/><path d="${starPath}" fill="#3d0b22" stroke="#ff74ba" stroke-width="1.15" stroke-linejoin="round"/></g><g class="fz3-eye-socket"><g class="fz3-p-sclera"><circle cx="80" cy="80" r="47.5" fill="#fdf4f9"/><circle cx="80" cy="80" r="56" fill="url(#${uid}-sclera-halo)"/><circle cx="80" cy="80" r="47.5" fill="none" stroke="#ffffff" stroke-width=".9" stroke-opacity=".28"/></g><g class="fz3-p-eyeball-clip" clip-path="url(#${uid}-sclera-clip)"><g class="fz3-p-eyeball"><g class="fz3-p-iris-outer"><circle cx="80" cy="80" r="32" fill="#cf7aa7"/></g><g class="fz3-p-iris-blue"><circle cx="80" cy="80" r="24" fill="#fdf4f9"/><circle cx="80" cy="80" r="23" fill="#a8336e"/></g><g class="fz3-p-pupil"><circle cx="80" cy="80" r="16.4" fill="none" stroke="#ffd2ea" stroke-width=".25"/><circle cx="80" cy="80" r="15.8" fill="#61133c"/></g><g class="fz3-p-highlight"><circle cx="98" cy="100.5" r="18" fill="url(#${uid}-hl-halo)"/><circle cx="98" cy="100.5" r="11" fill="#fff7fb"/></g></g></g><g class="fz3-lid-cover" clip-path="url(#${uid}-lid-clip)"><path class="fz3-lid-upper" d="M20 60 Q80 90 140 60 V-40 H20 Z" fill="#3b0a22" style="transform:translateY(-90px)"/><path class="fz3-lid-lower" d="M20 112 Q80 100 140 112 V180 H20 Z" fill="#3b0a22" style="transform:translateY(90px)"/></g></g><circle class="fz3-eye-flicker" cx="80" cy="80" r="68.6" fill="#ffd8ec" pointer-events="none"/><g clip-path="url(#${uid}-disc-clip)" opacity=".46"><rect x="12" y="10" width="136" height="146" fill="url(#${uid}-lines)"/></g></g><g class="fz3-glitch-blocks"><use href="#${uid}-image" class="fz3-glitch-1" clip-path="url(#${uid}-slice-1)"/><use href="#${uid}-image" class="fz3-glitch-2" clip-path="url(#${uid}-slice-2)"/><use href="#${uid}-image" class="fz3-glitch-3" clip-path="url(#${uid}-slice-3)"/><use href="#${uid}-image" class="fz3-glitch-4" clip-path="url(#${uid}-slice-4)"/><use href="#${uid}-image" class="fz3-glitch-5" clip-path="url(#${uid}-slice-5)"/></g></g></g></svg>`;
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
  let phase = (!HOT_RELOAD_PARAM && (FORCE_BOOT_PARAM || prefs.autoBoot)) ? 'boot' : 'dock';
  let previewMood = '';
  let previewTimer = null;
  let lastInteractionAt = Date.now();
  let autoBriefingDone = false;
  let assistantMode = 'antigravity';
  let activePersona = readPref(KEYS.persona, 'fairy') === 'youkai' ? 'youkai' : 'fairy';
  let duoMode = false;
  let partnerPersona = activePersona === 'youkai' ? 'fairy' : 'youkai';
  let activeSpeakerPersona = '';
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
    duoMode: false,
    dropAutoSend: false,
    speechSummaryOnly: true,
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
  const partnerCoreEl = $('core-partner');
  const partnerEyeEl = $('partner-eye');
  const bootStageEl = $('boot-stage');
  const bootVideo = $('boot-video');
  const bootBar = $('boot-bar');
  const bootPct = $('boot-pct');
  const bubbleEl = $('bubble');
  const radialWheelEl = $('radial-wheel');
  const coreChipEl = $('core-toast-chip');
  const partnerChipEl = $('partner-toast-chip');
  const settingsModal = $('settings-modal');
  const portalRiftEl = $('peer-portal-rift');
  const portalFillEl = $('peer-portal-fill');
  const portalDockEl = $('peer-portal-dock');
  const btnPeerJumpEl = $('btn-peer-jump');
  const btnPeerVaultEl = $('btn-peer-vault');
  const bVaultCountEl = $('b-vault-count');
  const bVaultBoxEl = $('b-vault-box');
  const bVaultListEl = $('b-vault-list');
  const setVaultListEl = $('set-vault-list');

  let peerState = null;
  let draftPeerCfg = null;
  let wasStandbyPortalOnly = false;
  let portalDashActive = false;
  let portalDashRaf = 0;
  let portalDashFallbackTimer = null;
  let portalDashLocalPos = null;
  let portalArriveActive = false;
  let portalArriveRaf = 0;
  let portalArriveTimer = null;
  let portalSummonClearTimer = null;
  let vaultDrawerOpen = false;
  let localXhrTransfer = null;
  let lastVaultRenderSig = '';
  const portalDragState = {
    active: false,
    edge: 'left',
    yRatio: 0.5,
    startAt: 0,
    triggered: false,
    persona: 'fairy',
  };

  $('eye-halo-slot').innerHTML = buildHaloSvg('halo');
  $('eye-pulse-slot').innerHTML = PULSE_SVG;
  if ($('partner-halo-slot')) $('partner-halo-slot').innerHTML = buildHaloSvg('halo-p');
  if ($('partner-pulse-slot')) $('partner-pulse-slot').innerHTML = PULSE_SVG;

  let signalEl = null;
  let imageEl = null;
  let cornersEl = null;
  let scleraEl = null;
  let irisOuterEl = null;
  let irisBlueEl = null;
  let pupilEl = null;
  let highlightEl = null;
  let eyeballEl = null;
  let eyeballClipEl = null;
  let upperLidEl = null;
  let lowerLidEl = null;
  let noiseEl = null;
  let displaceEl = null;
  let sliceRects = [];
  let mountedPersona = '';
  let currentLidMood = '';

  let partnerScleraEl = null;
  let partnerIrisOuterEl = null;
  let partnerIrisBlueEl = null;
  let partnerPupilEl = null;
  let partnerHighlightEl = null;
  let partnerEyeballEl = null;
  let partnerEyeballClipEl = null;
  let partnerUpperLidEl = null;
  let partnerLowerLidEl = null;
  let mountedPartnerPersona = '';
  let partnerLidMood = '';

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
    eyeballClipEl = mainEyeEl.querySelector('.fz3-image .fz3-p-eyeball-clip');
    upperLidEl = mainEyeEl.querySelector('.fz3-image .fz3-lid-upper');
    lowerLidEl = mainEyeEl.querySelector('.fz3-image .fz3-lid-lower');
    noiseEl = mainEyeEl.querySelector('.fz3-noise-el');
    displaceEl = mainEyeEl.querySelector('.fz3-displace-el');
    sliceRects = Array.from(mainEyeEl.querySelectorAll('[id^="main-slice-"] rect'));
    currentLidMood = '';
  }

  function rebindPartnerEyeSvgRefs() {
    if (!partnerEyeEl) return;
    partnerScleraEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-sclera');
    partnerIrisOuterEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-iris-outer');
    partnerIrisBlueEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-iris-blue');
    partnerPupilEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-pupil');
    partnerHighlightEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-highlight');
    partnerEyeballEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-eyeball');
    partnerEyeballClipEl = partnerEyeEl.querySelector('.fz3-image .fz3-p-eyeball-clip');
    partnerUpperLidEl = partnerEyeEl.querySelector('.fz3-image .fz3-lid-upper');
    partnerLowerLidEl = partnerEyeEl.querySelector('.fz3-image .fz3-lid-lower');
    partnerLidMood = '';
  }

  function mountPersonaEyeSvg(persona = 'fairy') {
    const p = persona === 'youkai' ? 'youkai' : 'fairy';
    if (mountedPersona !== p) {
      mountedPersona = p;
      $('main-eye-svg').innerHTML = p === 'youkai' ? buildYoukaiMainEyeSvg('main') : buildMainEyeSvg('main');
      if ($('corner-logo')) $('corner-logo').innerHTML = buildMiniEyeSvg('corner', p);
      $('set-eye-slot').innerHTML = buildMiniEyeSvg('set', p);
      rebindEyeSvgRefs();
    }
    partnerPersona = p === 'youkai' ? 'fairy' : 'youkai';
    mountPartnerEyeSvg(partnerPersona);
  }

  function mountPartnerEyeSvg(persona = 'youkai') {
    if (!partnerCoreEl || !$('partner-eye-svg')) return;
    const p = persona === 'youkai' ? 'youkai' : 'fairy';
    partnerCoreEl.dataset.persona = p;
    partnerCoreEl.setAttribute('aria-label', p === 'youkai' ? 'Youkai' : 'Fairy');
    if (mountedPartnerPersona === p) return;
    mountedPartnerPersona = p;
    $('partner-eye-svg').innerHTML = p === 'youkai' ? buildYoukaiMainEyeSvg('partner') : buildMainEyeSvg('partner');
    rebindPartnerEyeSvgRefs();
  }

  function setSpeakerState(persona = '') {
    const sp = (persona === 'fairy' || persona === 'youkai') ? persona : '';
    activeSpeakerPersona = sp;
    layerEl.dataset.speaker = sp;
    coreEl.dataset.speaking = (sp && sp === activePersona) ? '1' : '0';
    if (partnerCoreEl) {
      partnerCoreEl.dataset.speaking = (sp && isPartnerDisplayedLocally() && sp === partnerPersona) ? '1' : '0';
    }
    if (bubbleEl) {
      if (sp) bubbleEl.dataset.speaker = sp;
      else delete bubbleEl.dataset.speaker;
    }
  }

  function isPersonaOwnedLocally(persona) {
    if (!peerState) return true;
    if (peerState.localPersonas) {
      return peerState.localPersonas[persona === 'youkai' ? 'youkai' : 'fairy'] !== false;
    }
    return !peerState.standbyPortalOnly;
  }

  function isPartnerDisplayedLocally() {
    return Boolean(!eyeHidden && isPersonaOwnedLocally(partnerPersona) && (duoMode || !isPersonaOwnedLocally(activePersona)));
  }

  function isStandbyPortalOnly() {
    if (!peerState) return false;
    if (peerState.standbyPortalOnly) return true;
    return Boolean(
      peerState.connected &&
      peerState.remoteHasAny &&
      !isPersonaOwnedLocally('fairy') &&
      !isPersonaOwnedLocally('youkai')
    );
  }

  function syncDuoPartnerVisibility() {
    const localMain = !eyeHidden && isPersonaOwnedLocally(activePersona);
    const localPartner = isPartnerDisplayedLocally();
    const wasCoreHidden = coreEl.classList.contains('hidden');
    coreEl.classList.toggle('hidden', !localMain);
    layerEl.dataset.partnerSolo = (!localMain && localPartner) ? '1' : '0';
    if (partnerCoreEl) {
      const wasPartnerHidden = partnerCoreEl.classList.contains('hidden');
      partnerCoreEl.classList.toggle('hidden', !(phase === 'dock' && dockSettled && localPartner));
      layerEl.dataset.duo = duoMode ? '1' : '0';
      if (window.fairyDesktop && window.fairyDesktop.syncInteractiveRects) {
        if (wasCoreHidden !== !localMain || wasPartnerHidden !== !(phase === 'dock' && dockSettled && localPartner)) {
          window.fairyDesktop.syncInteractiveRects();
        }
      }
    }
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

  // ---------- Master Cubic-Bezier Clock & 3D Spring Gaze Tracking (Youkai ZZZ Saccade Physics) ----------
  const GAZE_MAX_TRAVEL = 8.2;
  const GAZE_RANGE_PX = 250;

  function createEyeMotionState() {
    return { gx: 0, gy: 0, vx: 0, vy: 0, prevTx: 0, prevTy: 0, focusPulse: 0, lastNow: 0 };
  }

  const mainEyeMotion = createEyeMotionState();
  const partnerEyeMotion = createEyeMotionState();
  let gazeTargetX = 0;
  let gazeTargetY = 0;
  let glanceOffsetX = 0;
  let lastGlobalCursorAt = performance.now();
  let dizzyUntil = 0;
  let blinkUntil = 0;
  let blinkDuration = 300;
  let partnerGazeTargetX = 0;
  let partnerGazeTargetY = 0;
  let partnerBlinkUntil = 0;
  let partnerBlinkDuration = 300;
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

  function applyLidPathsTo(upperEl, lowerEl, prevMood, mood) {
    if (!upperEl || !lowerEl || prevMood === mood) return prevMood;
    if (mood === 'comforting' || mood === 'done') {
      upperEl.setAttribute('d', 'M20 60 Q80 30 140 60 V-40 H20 Z');
      lowerEl.setAttribute('d', 'M20 112 Q80 100 140 112 V180 H20 Z');
    } else if (mood === 'smug') {
      upperEl.setAttribute('d', 'M20 56 Q80 76 140 56 V-40 H20 Z');
      lowerEl.setAttribute('d', 'M20 112 Q80 99 140 112 V180 H20 Z');
    } else if (mood === 'sleepy') {
      upperEl.setAttribute('d', 'M20 56 Q80 86 140 56 V-40 H20 Z');
      lowerEl.setAttribute('d', 'M20 114 Q80 104 140 114 V180 H20 Z');
    } else {
      upperEl.setAttribute('d', 'M20 60 Q80 90 140 60 V-40 H20 Z');
      lowerEl.setAttribute('d', 'M20 112 Q80 100 140 112 V180 H20 Z');
    }
    return mood;
  }

  function effectiveRateFor(mood) {
    if (mood === 'sleepy') return prefs.rate * 0.65;
    if (mood === 'working' || mood === 'alert') return prefs.rate * 1.25;
    return prefs.rate;
  }

  function renderEyeMotionTarget(cfg) {
    const {
      now,
      mood,
      phaseOffset = 0,
      sEl,
      clipEl,
      ioEl,
      ibEl,
      pEl,
      ebEl,
      hlEl,
      ulEl,
      llEl,
      prevLidMood,
      bUntil,
      bDuration,
      tx,
      ty,
      motion,
    } = cfg;
    if (!sEl || !ebEl || !pEl || !motion) return { lidMood: prevLidMood };

    const rate = effectiveRateFor(mood);
    const basePhase = (now * rate) / 1440 + phaseOffset;

    const scleraScale = 0.985 + (0.93 - 0.985) * readEyeProgress(basePhase);
    const scleraT = `scale(${scleraScale.toFixed(5)})`;
    sEl.style.transform = scleraT;
    if (clipEl) clipEl.style.transform = scleraT;

    const ioScale = 1 + (0.90 - 1) * readEyeProgress(basePhase + 45 / 1440);
    const ibScale = 1 + (0.87 - 1) * readEyeProgress(basePhase + 90 / 1440);
    let pupilScale = 1 + (0.85 - 1) * readEyeProgress(basePhase + 180 / 1440);
    if (mood === 'alert') {
      pupilScale = 0.8 + 0.05 * Math.sin(now / 70);
    } else if (mood === 'working') {
      pupilScale *= 0.92;
    }

    const dt = motion.lastNow ? Math.min(0.05, Math.max(0.004, (now - motion.lastNow) / 1000)) : 0.016;
    motion.lastNow = now;

    // Mechanical saccade spring-damper + optical focus pulse inspired by Youkai ZZZ clip
    const stiffness = 165;
    const damping = 22.5;
    const ax = (tx - motion.gx) * stiffness - motion.vx * damping;
    const ay = (ty - motion.gy) * stiffness - motion.vy * damping;
    motion.vx += ax * dt;
    motion.vy += ay * dt;
    motion.gx += motion.vx * dt;
    motion.gy += motion.vy * dt;
    const curR = Math.hypot(motion.gx, motion.gy);
    if (curR > 9.6) {
      const clampScale = 9.6 / curR;
      motion.gx *= clampScale;
      motion.gy *= clampScale;
    }

    const jump = Math.hypot(tx - motion.prevTx, ty - motion.prevTy);
    motion.prevTx = tx;
    motion.prevTy = ty;
    const speed = Math.hypot(motion.vx, motion.vy);
    if (jump > 1.3 || speed > 52) {
      motion.focusPulse = Math.min(1, motion.focusPulse + Math.min(0.85, jump * 0.14 + speed * 0.0018));
    }
    motion.focusPulse *= Math.exp(-dt * 7.2);
    pupilScale *= (1 - 0.10 * motion.focusPulse);

    const gx = motion.gx;
    const gy = motion.gy;
    const mag = Math.hypot(gx, gy);
    const norm = Math.min(1, mag / GAZE_MAX_TRAVEL);
    const norm2 = norm * norm;
    const angleDeg = mag > 0.08 ? (Math.atan2(gy, gx) * 180) / Math.PI : 0;

    ebEl.style.transform = `translate(${gx.toFixed(2)}px, ${gy.toFixed(2)}px)`;
    ioEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg) scale(${(ioScale * (1 - 0.05 * norm2)).toFixed(4)}, ${(ioScale * (1 + 0.015 * norm2)).toFixed(4)}) rotate(${(-angleDeg).toFixed(1)}deg)`;
    ibEl.style.transform = `translate(${(gx * 0.18).toFixed(2)}px, ${(gy * 0.18).toFixed(2)}px) rotate(${angleDeg.toFixed(1)}deg) scale(${(ibScale * (1 - 0.09 * norm2)).toFixed(4)}, ${(ibScale * (1 + 0.02 * norm2)).toFixed(4)}) rotate(${(-angleDeg).toFixed(1)}deg)`;
    pEl.style.transform = `translate(${(gx * 0.32).toFixed(2)}px, ${(gy * 0.32).toFixed(2)}px) rotate(${angleDeg.toFixed(1)}deg) scale(${(pupilScale * (1 - 0.13 * norm2)).toFixed(4)}, ${(pupilScale * (1 + 0.025 * norm2)).toFixed(4)}) rotate(${(-angleDeg).toFixed(1)}deg)`;
    hlEl.style.transform = `translate(${(-gx * 0.18).toFixed(2)}px, ${(-gy * 0.18).toFixed(2)}px)`;

    const nextLidMood = applyLidPathsTo(ulEl, llEl, prevLidMood, mood);
    const clipProg = readEyeProgress(basePhase);
    if (now < bUntil) {
      const elapsed = bDuration - (bUntil - now);
      const u = Math.min(1, Math.max(0, elapsed / bDuration));
      const close = u < 0.45 ? u / 0.45 : u < 0.56 ? 1 : (1 - u) / 0.44;
      const eased = close * close * (3 - 2 * close);
      ulEl.style.transform = `translateY(${(-70 + 114 * eased).toFixed(2)}px)`;
      llEl.style.transform = `translateY(${(70 - 88 * eased).toFixed(2)}px)`;
    } else if (mood === 'thinking') {
      ulEl.style.transform = `translateY(${(14.5 + clipProg).toFixed(2)}px) scaleY(${(0.55 + 0.45 * clipProg).toFixed(4)})`;
      llEl.style.transform = 'translateY(90px)';
    } else if (mood === 'working') {
      ulEl.style.transform = `translateY(${(16 + 0.8 * clipProg).toFixed(2)}px) scaleY(${(0.5 + 0.35 * clipProg).toFixed(4)})`;
      llEl.style.transform = 'translateY(90px)';
    } else if (mood === 'comforting') {
      ulEl.style.transform = `translateY(${(-4 + 8 * clipProg).toFixed(2)}px)`;
      llEl.style.transform = 'translateY(90px)';
    } else if (mood === 'done') {
      ulEl.style.transform = `translateY(${(-6 + 8 * clipProg).toFixed(2)}px)`;
      llEl.style.transform = 'translateY(90px)';
    } else if (mood === 'smug') {
      ulEl.style.transform = `translateY(${(17 + 1.5 * clipProg).toFixed(2)}px)`;
      llEl.style.transform = `translateY(${(-7 - 1.2 * clipProg).toFixed(2)}px)`;
    } else if (mood === 'sleepy') {
      ulEl.style.transform = `translateY(${(30 + 5.5 * clipProg).toFixed(2)}px)`;
      llEl.style.transform = 'translateY(-3px)';
    } else {
      ulEl.style.transform = 'translateY(-90px)';
      llEl.style.transform = 'translateY(90px)';
    }
    return { lidMood: nextLidMood };
  }

  function computeMoodGazeTarget(mood, now, tgx, tgy, withGlance = false) {
    let tx = tgx;
    let ty = tgy;
    if (now < dizzyUntil) {
      return { tx: Math.cos(now / 52) * 8.5, ty: Math.sin(now / 52) * 8.5 };
    }
    const cursorRecent = (now - lastGlobalCursorAt) < 6000;
    if (cursorRecent) {
      if (mood === 'sleepy') {
        tx = tgx * 0.55;
        ty = tgy * 0.4 + 3.6;
      }
      return { tx, ty };
    }
    if (mood === 'thinking') {
      tx = Math.sin(now / 520) * 6.2;
      ty = -1.4;
    } else if (mood === 'sleepy') {
      tx = 0;
      ty = 4.2;
    } else if (mood === 'smug' && Math.abs(tgx) < 0.6) {
      tx = 5.0;
      ty = -1.2;
    } else if (withGlance) {
      tx += glanceOffsetX;
    }
    return { tx, ty };
  }

  function renderEyeFrame(now) {
    if (!scleraEl || !eyeballEl || !pupilEl) return;
    if (now >= dizzyUntil && layerEl.dataset.dizzy === '1') layerEl.dataset.dizzy = '0';
    if (now - lastGlobalCursorAt > 8000) {
      gazeTargetX *= 0.96;
      gazeTargetY *= 0.96;
      partnerGazeTargetX *= 0.96;
      partnerGazeTargetY *= 0.96;
    }

    const baseMood = currentMood();
    const isMainListening = duoMode && phase === 'dock' && activeSpeakerPersona && activeSpeakerPersona !== activePersona;
    const mainMood = isMainListening ? (activePersona === 'youkai' ? 'smug' : 'thinking') : baseMood;
    const g = computeMoodGazeTarget(mainMood, now, gazeTargetX, gazeTargetY, true);
    const tx = isMainListening ? partnerSide * 7.2 : g.tx;
    const ty = isMainListening ? 0 : g.ty;

    const res = renderEyeMotionTarget({
      now,
      mood: mainMood,
      phaseOffset: 0,
      sEl: scleraEl,
      clipEl: eyeballClipEl,
      ioEl: irisOuterEl,
      ibEl: irisBlueEl,
      pEl: pupilEl,
      ebEl: eyeballEl,
      hlEl: highlightEl,
      ulEl: upperLidEl,
      llEl: lowerLidEl,
      prevLidMood: currentLidMood,
      bUntil: blinkUntil,
      bDuration: blinkDuration,
      tx,
      ty,
      motion: mainEyeMotion,
    });
    currentLidMood = res.lidMood;
  }

  function renderPartnerEyeFrame(now) {
    if (!isPartnerDisplayedLocally() || phase !== 'dock' || !dockSettled || eyeHidden) return;
    if (!partnerScleraEl || !partnerEyeballEl || !partnerPupilEl) return;
    const isPartnerListening = Boolean(activeSpeakerPersona && activeSpeakerPersona !== partnerPersona);
    const isPartnerSpeaking = Boolean(activeSpeakerPersona && activeSpeakerPersona === partnerPersona);
    const pMood = isPartnerSpeaking
      ? 'comforting'
      : isPartnerListening
        ? (partnerPersona === 'youkai' ? 'smug' : 'thinking')
        : (partnerPersona === 'youkai' ? 'smug' : currentMood());
    const g = computeMoodGazeTarget(pMood, now, partnerGazeTargetX, partnerGazeTargetY, false);
    const tx = isPartnerListening ? -partnerSide * 7.2 : g.tx;
    const ty = isPartnerListening ? 0 : g.ty;

    const res = renderEyeMotionTarget({
      now,
      mood: pMood,
      phaseOffset: 0.34,
      sEl: partnerScleraEl,
      clipEl: partnerEyeballClipEl,
      ioEl: partnerIrisOuterEl,
      ibEl: partnerIrisBlueEl,
      pEl: partnerPupilEl,
      ebEl: partnerEyeballEl,
      hlEl: partnerHighlightEl,
      ulEl: partnerUpperLidEl,
      llEl: partnerLowerLidEl,
      prevLidMood: partnerLidMood,
      bUntil: partnerBlinkUntil,
      bDuration: partnerBlinkDuration,
      tx,
      ty,
      motion: partnerEyeMotion,
    });
    partnerLidMood = res.lidMood;
  }

  function startMotionLoop() {
    if (rafId) return;
    schedulePartnerBlinkLoop();
    const tick = (now) => {
      rafId = 0;
      if (phase !== 'boot') {
        renderEyeFrame(now);
        renderPartnerEyeFrame(now);
      }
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
  let lastWindowLayout = { x: 0, y: 0, width: displayBounds.width, height: displayBounds.height, coreX: 130, coreY: 130, flip: false, side: 'right', fullscreen: true };
  let lastFocusable = null;
  let chatInputActive = false;
  let corePasteFocusActive = false;
  let corePasteFocusTimer = null;

  function syncWindowFocusability(forceFocus = false) {
    if (!window.fairyDesktop || !window.fairyDesktop.setFocusable) return;
    const needKeyboard =
      !settingsModal.classList.contains('hidden') ||
      corePasteFocusActive ||
      (!bubbleEl.classList.contains('hidden') && (bubbleEl.dataset.mode === 'hybrid' || bubbleEl.dataset.mode === 'usage' || chatInputActive));
    if (needKeyboard === lastFocusable) {
      if (forceFocus && needKeyboard) {
        window.fairyDesktop.setFocusable(true);
      }
      return;
    }
    lastFocusable = needKeyboard;
    window.fairyDesktop.setFocusable(needKeyboard);
  }

  function disarmCorePasteFocus() {
    clearTimeout(corePasteFocusTimer);
    corePasteFocusTimer = null;
    if (!corePasteFocusActive) return;
    corePasteFocusActive = false;
    syncWindowFocusability();
  }

  function armCorePasteFocus(durationMs = 15000) {
    if (phase !== 'dock') return;
    clearTimeout(corePasteFocusTimer);
    corePasteFocusActive = true;
    syncWindowFocusability(true);
    try { window.focus(); } catch {}
    corePasteFocusTimer = setTimeout(() => {
      corePasteFocusTimer = null;
      corePasteFocusActive = false;
      syncWindowFocusability();
    }, durationMs);
  }

  window.addEventListener('blur', () => {
    disarmCorePasteFocus();
  });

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
  let partnerBlinkLoopTimer = null;
  function triggerBlink(dur = 300) {
    blinkDuration = dur;
    blinkUntil = performance.now() + dur;
    mainEyeEl.dataset.blink = '1';
    setTimeout(() => {
      mainEyeEl.dataset.blink = '0';
    }, dur);
  }

  function triggerPartnerBlink(dur = 300) {
    if (!partnerEyeEl) return;
    partnerBlinkDuration = dur;
    partnerBlinkUntil = performance.now() + dur;
    partnerEyeEl.dataset.blink = '1';
    setTimeout(() => {
      partnerEyeEl.dataset.blink = '0';
    }, dur);
  }

  function schedulePartnerBlinkLoop() {
    clearTimeout(partnerBlinkLoopTimer);
    if (phase === 'boot') return;
    const wait = randomBetween(2900, 5400);
    partnerBlinkLoopTimer = setTimeout(() => {
      if (phase === 'boot') return;
      if (isPartnerDisplayedLocally() && phase === 'dock' && dockSettled) {
        triggerPartnerBlink(280);
      }
      schedulePartnerBlinkLoop();
    }, wait);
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
        const dir = Math.random() < 0.5 ? -5.8 : 5.8;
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

  function computePolarGaze(dx, dy) {
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-3) return { tx: 0, ty: 0 };
    const mag = Math.tanh(dist / GAZE_RANGE_PX) * GAZE_MAX_TRAVEL;
    return {
      tx: (dx / dist) * mag,
      ty: (dy / dist) * mag,
    };
  }

  function updateGaze(clientX, clientY) {
    const rect = coreEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const mg = computePolarGaze(clientX - cx, clientY - cy);
    gazeTargetX = mg.tx;
    gazeTargetY = mg.ty;
    if (isPartnerDisplayedLocally() && partnerCoreEl && !partnerCoreEl.classList.contains('hidden')) {
      const pr = partnerCoreEl.getBoundingClientRect();
      if (pr.width > 0) {
        const pcx = pr.left + pr.width / 2;
        const pcy = pr.top + pr.height / 2;
        const pg = computePolarGaze(clientX - pcx, clientY - pcy);
        partnerGazeTargetX = pg.tx;
        partnerGazeTargetY = pg.ty;
      }
    }
  }

  function updateMousePassthrough(clientX, clientY) {
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      updateGaze(clientX, clientY);
    }
    if ((portalDashActive || portalArriveActive) && settingsModal.classList.contains('hidden')) {
      setIgnoreMouse(true);
      return;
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

  const DUO_GAP = 148;

  function setCoreCssPos(localX, localY, partnerLocalX = localX + DUO_GAP, partnerLocalY = localY) {
    const root = document.documentElement;
    root.style.setProperty('--fz3-dock-x', `${Math.round(localX)}px`);
    root.style.setProperty('--fz3-dock-y', `${Math.round(localY)}px`);
    root.style.setProperty('--fz3-partner-x', `${Math.round(partnerLocalX)}px`);
    root.style.setProperty('--fz3-partner-y', `${Math.round(partnerLocalY)}px`);
  }

  function isVerticalBubbleMode() {
    const m = bubbleEl.dataset.mode || '';
    return m === 'toast' || m === 'turn';
  }

  function placeBubble(
    localCx = lastWindowLayout.coreX,
    localCy = lastWindowLayout.coreY,
    areaW = lastWindowLayout.width,
    areaH = lastWindowLayout.height,
    forcedSideOrFlip = lastWindowLayout.side || lastWindowLayout.flip,
    partnerLocalCx = lastWindowLayout.partnerX
  ) {
    if (bubbleEl.classList.contains('hidden')) return;
    const halfEye = DOCK_SIZE / 2;
    const hasPartner = Number.isFinite(partnerLocalCx) && partnerLocalCx !== localCx;
    const leftEdgeCx = hasPartner ? Math.min(localCx, partnerLocalCx) : localCx;
    const rightEdgeCx = hasPartner ? Math.max(localCx, partnerLocalCx) : localCx;

    const side = (typeof forcedSideOrFlip === 'string')
      ? forcedSideOrFlip
      : isVerticalBubbleMode()
        ? ((bubbleEl.dataset.speaker || activePersona) === 'youkai' ? 'bottom' : 'top')
        : (typeof forcedSideOrFlip === 'boolean'
            ? (forcedSideOrFlip ? 'left' : 'right')
            : ((rightEdgeCx + halfEye + 16 + Math.max(268, bubbleEl.offsetWidth || 304) > areaW - 12) ? 'left' : 'right'));

    if (side === 'top' || side === 'bottom') {
      const W = Math.max(240, bubbleEl.offsetWidth || 288);
      const H = Math.max(48, bubbleEl.offsetHeight || 76);
      const vGap = 12;
      const margin = 10;
      const clusterMidX = hasPartner ? (leftEdgeCx + rightEdgeCx) / 2 : localCx;
      const x = Math.round(Math.min(Math.max(clusterMidX - W / 2, margin), Math.max(margin, areaW - W - margin)));
      const rawY = side === 'top' ? (localCy - halfEye - vGap - H) : (localCy + halfEye + vGap);
      const y = Math.round(Math.min(Math.max(rawY, 8), Math.max(8, areaH - H - 8)));
      const sp = bubbleEl.dataset.speaker || activePersona;
      const speakerEyeX = (hasPartner && sp !== activePersona) ? partnerLocalCx : localCx;
      const tailX = Math.round(Math.min(Math.max(speakerEyeX - x, 20), W - 20));
      bubbleEl.style.setProperty('--tail-x', `${tailX}px`);
      bubbleEl.style.left = `${x}px`;
      bubbleEl.style.top = `${y}px`;
      bubbleEl.dataset.side = side;
    } else {
      bubbleEl.style.removeProperty('--tail-x');
      const W = Math.max(268, bubbleEl.offsetWidth || 304);
      const H = Math.max(80, bubbleEl.offsetHeight || 190);
      const gap = 16;
      const margin = 12;
      const flip = side === 'left';
      const rawX = flip ? leftEdgeCx - halfEye - gap - W : rightEdgeCx + halfEye + gap;
      const x = Math.round(Math.min(Math.max(rawX, margin), Math.max(margin, areaW - W - margin)));
      const minCy = Math.min(Math.round(H / 2 + 10), Math.round(areaH / 2));
      const maxCy = Math.max(minCy, areaH - Math.round(H / 2 + 10));
      const y = Math.round(Math.min(Math.max(localCy, minCy), maxCy));
      bubbleEl.style.left = `${x}px`;
      bubbleEl.style.top = `${y}px`;
      bubbleEl.dataset.side = side;
    }

    if (window.fairyDesktop && window.fairyDesktop.syncInteractiveRects) {
      window.fairyDesktop.syncInteractiveRects();
    }
  }

  function syncWindowLayout() {
    syncWindowFocusability();
    syncDuoPartnerVisibility();
    const pos = ensureDockScreenPos();
    const localMainVisible = !eyeHidden && isPersonaOwnedLocally(activePersona);
    const duoVisible = Boolean(phase === 'dock' && dockSettled && isPartnerDisplayedLocally());
    const singleLocalIsPartner = !localMainVisible && duoVisible;
    partnerSide = (pos.x + DUO_GAP + EYE_MARGIN > displayBounds.x + displayBounds.width) ? -1 : 1;
    const partnerScreenX = duoVisible ? (singleLocalIsPartner ? pos.x : (pos.x + partnerSide * DUO_GAP)) : pos.x;
    const leftCoreScreenX = Math.min(localMainVisible ? pos.x : partnerScreenX, duoVisible ? partnerScreenX : pos.x);
    const rightCoreScreenX = Math.max(localMainVisible ? pos.x : partnerScreenX, duoVisible ? partnerScreenX : pos.x);
    const bubbleOpen = !bubbleEl.classList.contains('hidden');
    const verticalBubble = bubbleOpen && isVerticalBubbleMode();

    const peerEdge = peerState?.peerEdge === 'right' ? 'right' : 'left';
    const wantFullscreen = phase === 'boot' || phase === 'greet' || !dockSettled || !settingsModal.classList.contains('hidden') || portalDashActive || portalArriveActive;
    const allEyesRemote = Boolean(
      phase === 'dock' &&
      dockSettled &&
      !localMainVisible &&
      !duoVisible &&
      (isStandbyPortalOnly() || (peerState?.connected && peerState?.remoteHasAny))
    );

    if (portalDockEl) {
      portalDockEl.dataset.edge = peerEdge;
      const showDockHandle = Boolean(
        peerState?.connected &&
        peerState?.remoteHasAny &&
        (allEyesRemote || wantFullscreen)
      );
      const wasDockHidden = portalDockEl.classList.contains('hidden');
      portalDockEl.classList.toggle('hidden', !showDockHandle);
      if ($('peer-dock-label')) {
        $('peer-dock-label').textContent = portalDockEl.classList.contains('is-summoning')
          ? 'Đang bay...'
          : (peerState?.peerName ? `Gọi (${peerState.peerName.slice(0, 7)})` : 'Gọi Fairy');
      }
      if (wasDockHidden !== !showDockHandle && window.fairyDesktop && window.fairyDesktop.syncInteractiveRects) {
        window.fairyDesktop.syncInteractiveRects();
      }
    }

    if (allEyesRemote && !wantFullscreen && !bubbleOpen && !wheelOpen) {
      const dockW = 44;
      const dockH = 116;
      const dockX = peerEdge === 'right' ? (displayBounds.x + displayBounds.width - dockW) : displayBounds.x;
      const dockY = Math.round(Math.min(Math.max(pos.y - Math.round(dockH / 2), displayBounds.y + 8), displayBounds.y + displayBounds.height - dockH - 8));
      lastWindowLayout = {
        x: dockX,
        y: dockY,
        width: dockW,
        height: dockH,
        coreX: -200,
        coreY: -200,
        partnerX: -200,
        flip: peerEdge === 'right',
        side: peerEdge,
        fullscreen: false,
      };
      if (window.fairyDesktop && window.fairyDesktop.setWindowRect) {
        window.fairyDesktop.setWindowRect({ x: dockX, y: dockY, width: dockW, height: dockH });
      }
      if (window.fairyDesktop && window.fairyDesktop.syncInteractiveRects) {
        window.fairyDesktop.syncInteractiveRects();
      }
      return;
    }

    if (wantFullscreen) {
      const hasOverridePos = (portalDashActive || portalArriveActive) && portalDashLocalPos;
      const localX = hasOverridePos ? portalDashLocalPos.x : (pos.x - displayBounds.x);
      const localY = hasOverridePos ? portalDashLocalPos.y : (pos.y - displayBounds.y);
      const partnerLocalX = hasOverridePos ? portalDashLocalPos.partnerX : (partnerScreenX - displayBounds.x);
      const rightLocalX = Math.max(localX, partnerLocalX);
      const halfEye = DOCK_SIZE / 2;
      let side = 'right';
      let flip = false;
      if (verticalBubble) {
        const bubbleH = Math.max(48, bubbleEl.offsetHeight || 76);
        const vGap = 12;
        const edgePad = 14;
        const sp = bubbleEl.dataset.speaker || activePersona;
        const preferTop = sp !== 'youkai';
        const canTop = (localY - halfEye - vGap - bubbleH - edgePad) >= 0;
        const canBottom = (localY + halfEye + vGap + bubbleH + edgePad) <= displayBounds.height;
        side = preferTop ? (canTop || !canBottom ? 'top' : 'bottom') : (canBottom || !canTop ? 'bottom' : 'top');
      } else {
        flip = (rightLocalX + halfEye + 16 + Math.max(268, bubbleEl.offsetWidth || 304) + 12) > displayBounds.width;
        side = flip ? 'left' : 'right';
      }
      lastWindowLayout = {
        x: displayBounds.x,
        y: displayBounds.y,
        width: displayBounds.width,
        height: displayBounds.height,
        coreX: localX,
        coreY: localY,
        partnerX: partnerLocalX,
        flip,
        side,
        fullscreen: true,
      };
      setCoreCssPos(localX, localY, partnerLocalX, localY);
      if (window.fairyDesktop && window.fairyDesktop.setWindowRect) {
        window.fairyDesktop.setWindowRect({ fullscreen: true });
      }
      if ((portalDashActive || portalArriveActive) && settingsModal.classList.contains('hidden')) {
        setIgnoreMouse(true);
      }
      placeBubble(localX, localY, displayBounds.width, displayBounds.height, side, partnerLocalX);
      return;
    }

    const baseMargin = (wheelOpen && !bubbleOpen) ? WHEEL_MARGIN : EYE_MARGIN;
    let winW = Math.min(displayBounds.width, (rightCoreScreenX - leftCoreScreenX) + baseMargin * 2);
    let winH = Math.min(displayBounds.height, baseMargin * 2);
    let rawWinX = leftCoreScreenX - baseMargin;
    let rawWinY = pos.y - Math.round(winH / 2);
    let flip = false;
    let side = 'right';

    if (verticalBubble) {
      const bubbleW = Math.max(240, bubbleEl.offsetWidth || 288);
      const bubbleH = Math.max(48, bubbleEl.offsetHeight || 76);
      const vGap = 12;
      const edgePad = 14;
      const halfEye = DOCK_SIZE / 2;
      const sp = bubbleEl.dataset.speaker || activePersona;
      const preferTop = sp !== 'youkai';
      const canTop = (pos.y - halfEye - vGap - bubbleH - edgePad) >= displayBounds.y;
      const canBottom = (pos.y + halfEye + vGap + bubbleH + edgePad) <= (displayBounds.y + displayBounds.height);
      side = preferTop ? (canTop || !canBottom ? 'top' : 'bottom') : (canBottom || !canTop ? 'bottom' : 'top');
      const clusterCenterX = (leftCoreScreenX + rightCoreScreenX) / 2;
      const desiredLeft = Math.min(leftCoreScreenX - EYE_MARGIN, clusterCenterX - bubbleW / 2 - edgePad);
      const desiredRight = Math.max(rightCoreScreenX + EYE_MARGIN, clusterCenterX + bubbleW / 2 + edgePad);
      const desiredTop = side === 'top'
        ? Math.min(pos.y - EYE_MARGIN, pos.y - halfEye - vGap - bubbleH - edgePad)
        : (pos.y - EYE_MARGIN);
      const desiredBottom = side === 'bottom'
        ? Math.max(pos.y + EYE_MARGIN, pos.y + halfEye + vGap + bubbleH + edgePad)
        : (pos.y + EYE_MARGIN);
      winW = Math.min(displayBounds.width, Math.ceil(desiredRight - desiredLeft));
      winH = Math.min(displayBounds.height, Math.ceil(desiredBottom - desiredTop));
      rawWinX = desiredLeft;
      rawWinY = desiredTop;
    } else if (bubbleOpen) {
      const bubbleW = Math.max(268, bubbleEl.offsetWidth || 304);
      const bubbleH = Math.max(120, bubbleEl.offsetHeight || 240);
      const gap = 16;
      const bubbleEdgePad = 24;
      const halfEye = DOCK_SIZE / 2;
      flip = (rightCoreScreenX + halfEye + gap + bubbleW + bubbleEdgePad) > (displayBounds.x + displayBounds.width);
      side = flip ? 'left' : 'right';
      const desiredLeft = flip
        ? (leftCoreScreenX - halfEye - gap - bubbleW - bubbleEdgePad)
        : (leftCoreScreenX - EYE_MARGIN);
      const desiredRight = flip
        ? (rightCoreScreenX + EYE_MARGIN)
        : (rightCoreScreenX + halfEye + gap + bubbleW + bubbleEdgePad);
      winW = Math.min(displayBounds.width, Math.round(desiredRight - desiredLeft));
      winH = Math.min(displayBounds.height, Math.max(EYE_MARGIN * 2, bubbleH + 56));
      rawWinX = desiredLeft;
      rawWinY = pos.y - Math.round(winH / 2);
    }

    const maxWinX = displayBounds.x + Math.max(0, displayBounds.width - winW);
    const maxWinY = displayBounds.y + Math.max(0, displayBounds.height - winH);
    const winX = Math.round(Math.min(Math.max(rawWinX, displayBounds.x), maxWinX));
    const winY = Math.round(Math.min(Math.max(rawWinY, displayBounds.y), maxWinY));
    const localCx = pos.x - winX;
    const localCy = pos.y - winY;
    const partnerLocalCx = partnerScreenX - winX;

    lastWindowLayout = {
      x: winX,
      y: winY,
      width: winW,
      height: winH,
      coreX: localCx,
      coreY: localCy,
      partnerX: partnerLocalCx,
      flip,
      side,
      fullscreen: false,
    };
    setCoreCssPos(localCx, localCy, partnerLocalCx, localCy);
    if (window.fairyDesktop && window.fairyDesktop.setWindowRect) {
      window.fairyDesktop.setWindowRect({ x: winX, y: winY, width: winW, height: winH });
    }
    if (bubbleOpen) {
      placeBubble(localCx, localCy, winW, winH, side, partnerLocalCx);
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

  let partnerChipTimer = null;
  function showCoreChip(text, ms = 2200) {
    if (!coreChipEl || !text) return;
    clearTimeout(coreChipTimer);
    coreChipEl.textContent = text;
    coreChipEl.classList.remove('hidden');
    coreChipTimer = setTimeout(() => {
      coreChipEl.classList.add('hidden');
    }, ms);
  }

  function showPartnerChip(text, ms = 2200) {
    if (!partnerChipEl || !text) return;
    clearTimeout(partnerChipTimer);
    partnerChipEl.textContent = text;
    partnerChipEl.classList.remove('hidden');
    partnerChipTimer = setTimeout(() => {
      partnerChipEl.classList.add('hidden');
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
  function openBubble(mode = 'usage', customQuip = '', autoCloseMs = 0, opts = {}) {
    if (wheelOpen) closeRadialWheel();
    clearTimeout(turnBubbleTimer);
    bubbleEl.dataset.mode = mode;
    bubbleEl.dataset.assistant = assistantMode;
    const speaker = (opts?.speaker === 'fairy' || opts?.speaker === 'youkai') ? opts.speaker : activePersona;
    bubbleEl.dataset.speaker = speaker;
    const isDialogue = mode === 'toast' || mode === 'turn';
    if ($('bubble-head')) {
      $('bubble-head').textContent = opts?.headTitle || (speaker === 'youkai' ? 'YOUKAI' : 'FAIRY');
    }
    if (customQuip) {
      const cleanedQuip = isDialogue ? String(customQuip).replace(/^[—–-]\s*/, '') : String(customQuip);
      $('b-quip').textContent = cleanedQuip;
    } else if (liveState.dialogueQuip) {
      const fallbackQuip = String(liveState.dialogueQuip);
      $('b-quip').textContent = isDialogue ? fallbackQuip.replace(/^[—–-]\s*/, '') : fallbackQuip;
    }
    bubbleEl.classList.remove('hidden');
    renderBubble();
    syncWindowLayout();
    requestAnimationFrame(() => {
      if (!bubbleEl.classList.contains('hidden')) syncWindowLayout();
    });
    const closeDelay = autoCloseMs > 0 ? autoCloseMs : (mode === 'turn' ? 10000 : mode === 'toast' ? 4500 : 0);
    if (closeDelay > 0) {
      turnBubbleTimer = setTimeout(() => {
        if (!bubbleEl.classList.contains('hidden')) closeBubble();
      }, closeDelay);
    }
  }

  function closeBubble(opts = {}) {
    clearTimeout(turnBubbleTimer);
    chatInputActive = false;
    if (opts && opts.disarmPasteFocus) disarmCorePasteFocus();
    bubbleEl.classList.add('hidden');
    syncWindowLayout();
    if (phase === 'dock') setIgnoreMouse(true);
  }

  // ---------- Phase Switching (Boot -> Greet -> Dock) ----------
  const QUIPS = [
    '— Ting~ Mọi luồng HDD và Antigravity đang đồng bộ chuẩn xác ở 82 mili-giây, thưa Master.',
    'Hiệu năng của hệ thống này vẫn ở mức tối đa. Ngài cứ giao việc phức tạp lại đây.',
    'Tôi giải quyết phần nặng nhọc, Master chỉ cần duyệt kết quả — công bằng chứ?',
    'Đang chờ chỉ thị tiếp theo của ngài. Truyện kinh dị ngắn mang tên "Hóa đơn tiền điện tháng này" vẫn đang ghi sổ đấy nhé.',
  ];
  const YOUKAI_QUIPS = [
    'Hừm~ Màn hình bên này giờ do Youkai tiếp quản rồi nhé, Master.',
    'Dữ liệu của Fairy cứng nhắc lắm, cứ ném hết sang tôi xử lý cho nhanh~',
    'Chọc nhầm vào mắt đỏ là coi chừng tôi đổi màu giao diện của ngài đấy, Proxy.',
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
      if (slot === 'morning') return 'Cài đặt hoàn tất! Tôi là Youkai — rất hân hạnh được tiếp quản HDD sáng nay~';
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
  let youkaiHackCascadeRawBuf = null;
  let youkaiHackCascadeBuffer = null;
  let youkaiHackCascadeNode = null;
  let youkaiHackCascadeGain = null;
  let youkaiHackCascadeEl = null;

  function preloadYoukaiHackCascadeRaw() {
    if (youkaiHackCascadeRawBuf) return Promise.resolve(youkaiHackCascadeRawBuf);
    return fetch('/audio/youkai-hack-cascade.wav')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => {
        if (buf) youkaiHackCascadeRawBuf = buf;
        return youkaiHackCascadeRawBuf;
      })
      .catch(() => null);
  }
  preloadYoukaiHackCascadeRaw();

  function prepareYoukaiHackCascadeBuffer() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!youkaiAudioCtx) {
      try { youkaiAudioCtx = new AC(); } catch {}
    }
    const ac = youkaiAudioCtx;
    if (!ac) return;
    preloadYoukaiHackCascadeRaw().then((raw) => {
      if (!raw || ac !== youkaiAudioCtx) return;
      try {
        ac.decodeAudioData(raw.slice(0))
          .then((decoded) => {
            if (ac === youkaiAudioCtx) youkaiHackCascadeBuffer = decoded;
          })
          .catch(() => {});
      } catch {}
    });
  }

  function stopYoukaiHackCascadeAudio() {
    if (youkaiHackCascadeNode) {
      try { youkaiHackCascadeNode.stop(); } catch {}
      try { youkaiHackCascadeNode.disconnect(); } catch {}
      youkaiHackCascadeNode = null;
    }
    if (youkaiHackCascadeGain) {
      try { youkaiHackCascadeGain.disconnect(); } catch {}
      youkaiHackCascadeGain = null;
    }
    if (youkaiHackCascadeEl) {
      try {
        youkaiHackCascadeEl.pause();
        youkaiHackCascadeEl.currentTime = 0;
      } catch {}
      youkaiHackCascadeEl = null;
    }
  }

  function startYoukaiHackCascadeAudio() {
    const vol = Math.min(1, Math.max(0, prefs.volume / 100));
    stopYoukaiHackCascadeAudio();
    if (vol <= 0) return true;
    if (youkaiAudioCtx && youkaiHackCascadeBuffer) {
      try {
        if (youkaiAudioCtx.state === 'suspended') {
          try { youkaiAudioCtx.resume(); } catch {}
        }
        const src = youkaiAudioCtx.createBufferSource();
        const g = youkaiAudioCtx.createGain();
        src.buffer = youkaiHackCascadeBuffer;
        g.gain.setValueAtTime(vol, youkaiAudioCtx.currentTime);
        src.connect(g).connect(youkaiAudioCtx.destination);
        src.start(0);
        youkaiHackCascadeNode = src;
        youkaiHackCascadeGain = g;
        return true;
      } catch {}
    }
    try {
      const el = new Audio('/audio/youkai-hack-cascade.wav');
      el.volume = vol;
      el.play().catch(() => {});
      youkaiHackCascadeEl = el;
      return true;
    } catch {
      return false;
    }
  }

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
    stopYoukaiHackCascadeAudio();
    youkaiHackCascadeBuffer = null;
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

      const fireNoiseBurst = (durSec, bandFreq, gainPeak, delay = 0) => {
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
        filt.frequency.setValueAtTime(bandFreq, now + delay);
        filt.Q.setValueAtTime(1.5, now + delay);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.setValueAtTime(vol * gainPeak, now + delay);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + durSec);
        src.connect(filt).connect(g).connect(ac.destination);
        src.start(now + delay);
        src.stop(now + delay + durSec + 0.01);
      };

      if (kind === 'hack-enter') {
        // Punchy cyber-hijack impact + rising filtered tension bed bridging video-counter -> hack-code seamlessly
        fireTone('sine', 165, 52, 0.13, 0.22, 0);
        fireNoiseBurst(0.08, 2800, 0.16, 0);
        fireTone('triangle', 880, 1560, 0.075, 0.065, 0.015);
        const bedOsc = ac.createOscillator();
        const bedFilt = ac.createBiquadFilter();
        const bedGain = ac.createGain();
        bedOsc.type = 'sawtooth';
        bedOsc.frequency.setValueAtTime(58, now + 0.04);
        bedOsc.frequency.exponentialRampToValueAtTime(69, now + 2.35);
        bedFilt.type = 'lowpass';
        bedFilt.frequency.setValueAtTime(240, now + 0.04);
        bedFilt.frequency.exponentialRampToValueAtTime(680, now + 2.35);
        bedFilt.Q.setValueAtTime(2.2, now + 0.04);
        bedGain.gain.setValueAtTime(0.0001, now + 0.04);
        bedGain.gain.linearRampToValueAtTime(vol * 0.048, now + 0.18);
        bedGain.gain.setValueAtTime(vol * 0.045, now + 2.05);
        bedGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.40);
        bedOsc.connect(bedFilt).connect(bedGain).connect(ac.destination);
        bedOsc.start(now + 0.04);
        bedOsc.stop(now + 2.42);
      } else if (kind === 'code') {
        const f = 520 + ((value * 211) % 980);
        fireTone('triangle', f, f * 1.06, 0.028, 0.028);
        fireTone('square', f * 1.48, f * 1.32, 0.018, 0.014, 0.006);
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
        // Suction implosion inhale -> dead silence gap -> sub-bass slam & dissonant dread drone
        fireTone('sawtooth', 190, 52, 0.14, 0.16, 0);
        fireTone('sine', 42, 24, 0.65, 0.34, 0.17);
        fireNoiseBurst(0.38, 1380, 0.30, 0.17);
        fireTone('sawtooth', 860, 140, 0.32, 0.18, 0.17);
        fireTone('sawtooth', 52, 46, 0.96, 0.13, 0.20);
        fireTone('sawtooth', 55.5, 49.5, 0.96, 0.13, 0.20);
        fireNoiseBurst(0.28, 720, 0.20, 0.78);
      }
    } catch {}
  }

  function playPortalJumpSfx() {
    if (prefs.volume <= 0) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!youkaiAudioCtx) youkaiAudioCtx = new AC();
      const ac = youkaiAudioCtx;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      const vol = Math.min(1, prefs.volume / 100) * 0.22;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.28);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc.connect(g).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    } catch {}
  }

  const YOUKAI_WIN_SPRITES = {
    blank: null,
    codeShell: null,
    origCode: null,
  };
  const isSpriteReady = (img) => Boolean(img && img.complete && img.naturalWidth > 0);
  const ensureYoukaiWinSprites = () => {
    if (YOUKAI_WIN_SPRITES.blank) return;
    const loadSprite = (src) => {
      const img = new Image();
      img.src = src;
      return img;
    };
    YOUKAI_WIN_SPRITES.blank = loadSprite('/sprites/youkai-win-blank.png');
    YOUKAI_WIN_SPRITES.codeShell = loadSprite('/sprites/youkai-win-code-shell.png');
    YOUKAI_WIN_SPRITES.origCode = loadSprite('/sprites/youkai-win-orig-code.png');
  };
  ensureYoukaiWinSprites();

  function startYoukaiBootOverlay(videoEl = bootVideo) {
    ensureYoukaiWinSprites();
    stopYoukaiBoot();
    prepareYoukaiHackCascadeBuffer();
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
    const T_COUNTER_END_S = 2.00;
    const T_BAR_CUTOFF_S = 4.32;
    const HACK_DURATION_MS = 2650;
    const ORB_DURATION_MS = 5550;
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

    // Cascading Black & Youkai-Red dangerous CRT terminal windows progressively blanketing Stage 0
    const CODE_WINDOWS = [
      // Wave 1 (40ms..740ms): Outer perimeter & edges
      { spawnMs: 40, x: -0.03, y: -0.04, w: 0.39, h: 0.50, spd: 2.2, off: 0, title: 'CRITICAL // KERNEL_HIJACK' },
      { spawnMs: 200, x: 0.64, y: -0.04, w: 0.39, h: 0.50, spd: 2.4, off: 9, title: 'ERR 404 // UNKNOWN_ENTITY' },
      { spawnMs: 350, x: -0.03, y: 0.49, w: 0.39, h: 0.54, spd: 2.6, off: 13, title: 'ENOMEM // BUFFER_OVERFLOW' },
      { spawnMs: 490, x: 0.63, y: 0.48, w: 0.40, h: 0.55, spd: 2.5, off: 7, title: 'BREACH // FORCE_UNMOUNT' },
      { spawnMs: 620, x: 0.30, y: -0.04, w: 0.41, h: 0.51, spd: 2.8, off: 5, title: 'FAIRY.SYS // TERMINATED' },
      { spawnMs: 740, x: 0.30, y: 0.47, w: 0.41, h: 0.56, spd: 3.1, off: 2, title: 'ROOT_OVERRIDE // [0x61F0]' },
      // Wave 2 (850ms..1400ms): Mid-layer overlapping cascade sealing all background gaps
      { spawnMs: 850, x: -0.01, y: 0.22, w: 0.41, h: 0.53, spd: 3.2, off: 4, title: 'MEM_CORRUPT // 0xDEAD0040' },
      { spawnMs: 960, x: 0.59, y: 0.22, w: 0.42, h: 0.53, spd: 3.4, off: 11, title: 'CORE_DUMP // UNHANDLED' },
      { spawnMs: 1070, x: 0.27, y: 0.21, w: 0.45, h: 0.55, spd: 3.5, off: 6, title: 'OVERRIDE // H.D.D_LOCK', hero: true },
      { spawnMs: 1180, x: 0.04, y: 0.07, w: 0.43, h: 0.55, spd: 3.6, off: 1, title: 'ALERT // SYSTEM COMPROMISED', hero: true },
      { spawnMs: 1290, x: 0.52, y: 0.31, w: 0.44, h: 0.56, spd: 3.8, off: 8, title: 'YOUKAI.OS // PAYLOAD INJECT', hero: true },
      { spawnMs: 1400, x: 0.11, y: 0.34, w: 0.45, h: 0.57, spd: 3.9, off: 14, title: 'DAEMON_KILL // AUDIO_AGENT', hero: true },
      // Wave 3 (1510ms..1930ms): Foreground diagonal stack culminating in grand center hero terminal
      { spawnMs: 1510, x: 0.45, y: 0.08, w: 0.46, h: 0.58, spd: 4.0, off: 3, title: 'INJECT // FORCE_MOUNT_V3', hero: true },
      { spawnMs: 1640, x: 0.13, y: 0.14, w: 0.48, h: 0.62, spd: 4.2, off: 10, title: 'BREACH // ROOT_HIJACK_A8', hero: true },
      { spawnMs: 1780, x: 0.35, y: 0.19, w: 0.50, h: 0.64, spd: 4.3, off: 12, title: 'CRITICAL // FIREWALL_DOWN', hero: true },
      { spawnMs: 1930, x: 0.21, y: 0.08, w: 0.58, h: 0.78, spd: 4.5, off: 0, title: 'FATAL // H.D.D ACCESS VIOLATION', centerHero: true },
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

    let stage = 'video-counter';
    let stageStartMs = performance.now();
    let prevPctVal = -1;
    let pctChangeMs = stageStartMs;
    let displayLiquidPct = 0;
    let waveSplash = 0;
    let lastCodeTick = -1;
    let lastStaticGlitchIdx = -1;
    let codeBassPlayed = false;
    let hackCascadeStarted = false;
    let climaxSfxPlayed = false;
    let glitch63Played = false;
    let syncBlink1Played = false;
    let syncBlink2Played = false;
    let bootVoiceTriggered = false;
    let videoCounterStarted = false;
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

      // Layer 1: Soft optical CRT defocus (warm lit CRT clarity matching timer screen in Stage 0)
      ctx.globalAlpha = masterAlpha;
      ctx.filter = twoToneRed ? 'blur(0.65px) contrast(1.02) saturate(1.04)' : 'blur(0.95px) contrast(0.94) saturate(0.92)';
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
      ctx.globalAlpha = ((twoToneRed ? 0.22 : 0.28) + overexposure * 0.18) * masterAlpha;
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
      rGrad.addColorStop(0.5, twoToneRed ? 'rgba(218, 92, 158, 0.12)' : 'rgba(215, 175, 198, 0.065)');
      rGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = rGrad;
      ctx.fillRect(vx, rollY, vw, barH);

      // Layer 5: Horizontal VHS analog streaks (gentle in Stage 0 so pre-tinted window sprites retain exact tone)
      if (twoToneRed && vhsStreakCanvas) {
        const frameBucket = Math.floor(nowMs / 40);
        const jx = (frameBucket * 113) % 512;
        const jy = (frameBucket * 37) % 256;
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = 0.14 * masterAlpha;
        for (let gy = cyTop - jy; gy < cyTop + cH; gy += 256) {
          for (let gx = vx - jx; gx < vx + vw; gx += 512) {
            ctx.drawImage(vhsStreakCanvas, gx, gy);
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

      // Layer 6: Fine CRT horizontal scanlines (gentle in Stage 0 so pre-tinted original window sprites aren't darkened)
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = masterAlpha;
      const pitch = twoToneRed ? Math.max(3.5, cH / 122) : Math.max(3, cH / 148);
      const darkH = twoToneRed ? Math.max(1.2, pitch * 0.40) : Math.max(1.5, pitch * 0.48);
      ctx.fillStyle = twoToneRed
        ? 'rgba(24, 4, 16, 0.16)'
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

      // Layer 7: Subtle dark corner vignette (only darkens 4 corners lightly in Stage 0 like timer screen)
      const vig = ctx.createRadialGradient(
        vx + vw * 0.5,
        cyTop + cH * 0.5,
        cH * 0.28,
        vx + vw * 0.5,
        cyTop + cH * 0.5,
        vw * 0.68
      );
      vig.addColorStop(0, 'transparent');
      if (twoToneRed) {
        vig.addColorStop(0.68, 'transparent');
        vig.addColorStop(0.86, 'rgba(22, 3, 14, 0.25)');
        vig.addColorStop(1, 'rgba(10, 1, 6, 0.56)');
      } else {
        vig.addColorStop(0.66, 'rgba(10, 1, 6, 0.32)');
        vig.addColorStop(1, 'rgba(4, 0, 2, 0.86)');
      }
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

    // Draws extracted boot.webm Youkai-tinted window sprite when loaded, falling back cleanly to procedural CRT chrome
    const drawVintageCrtWindowChrome = (targetCtx, x, y, w, h, titleH, isDimBg = false, variant = 'code', seedOffset = 0) => {
      if (variant === 'alert' && isSpriteReady(YOUKAI_WIN_SPRITES.blank)) {
        targetCtx.save();
        if (isDimBg) targetCtx.globalAlpha *= 0.90;
        targetCtx.drawImage(YOUKAI_WIN_SPRITES.blank, x, y, w, h);
        targetCtx.restore();
        return { usedSprite: true, usedOrigCodeSprite: false };
      }
      if (variant === 'code') {
        if (isSpriteReady(YOUKAI_WIN_SPRITES.codeShell)) {
          targetCtx.save();
          if (isDimBg) targetCtx.globalAlpha *= 0.96;
          targetCtx.drawImage(YOUKAI_WIN_SPRITES.codeShell, x, y, w, h);
          targetCtx.restore();
          return { usedSprite: true, usedOrigCodeSprite: false };
        }
      }

      const alphaScale = isDimBg ? 0.86 : 0.98;
      const bodyY = y + titleH;
      const bodyH = Math.max(4, h - titleH);

      // Procedural fallback if sprites are not yet decoded
      const bodyGrad = targetCtx.createLinearGradient(x, bodyY, x + w, y + h);
      bodyGrad.addColorStop(0, `rgba(232, 224, 229, ${alphaScale})`);
      bodyGrad.addColorStop(0.50, `rgba(242, 236, 240, ${alphaScale})`);
      bodyGrad.addColorStop(1, `rgba(224, 215, 221, ${alphaScale})`);
      targetCtx.fillStyle = bodyGrad;
      targetCtx.fillRect(x, bodyY, w, bodyH);

      if (vhsStreakCanvas) {
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.rect(x, bodyY, w, bodyH);
        targetCtx.clip();
        targetCtx.globalAlpha = 0.22;
        const sx = (seedOffset * 47) % 256;
        const sy = (seedOffset * 19) % 128;
        targetCtx.drawImage(vhsStreakCanvas, sx, sy, 256, 128, x, bodyY, w, bodyH);
        targetCtx.restore();
      }

      if (variant === 'alert') {
        const topPlum = targetCtx.createLinearGradient(x, bodyY, x, bodyY + bodyH * 0.24);
        topPlum.addColorStop(0, 'rgba(68, 20, 48, 0.72)');
        topPlum.addColorStop(0.55, 'rgba(78, 26, 56, 0.28)');
        topPlum.addColorStop(1, 'rgba(78, 26, 56, 0)');
        targetCtx.fillStyle = topPlum;
        targetCtx.fillRect(x, bodyY, w, bodyH * 0.24);

        const midY = bodyY + bodyH * 0.18;
        const midH = bodyH * 0.44;
        const midPlumH = targetCtx.createLinearGradient(x, midY, x + w * 0.85, midY);
        midPlumH.addColorStop(0, 'rgba(74, 24, 54, 0.52)');
        midPlumH.addColorStop(0.58, 'rgba(88, 34, 66, 0.34)');
        midPlumH.addColorStop(1, 'rgba(88, 34, 66, 0)');
        targetCtx.fillStyle = midPlumH;
        targetCtx.fillRect(x, midY, w * 0.86, midH);
      } else {
        const leftPlum = targetCtx.createLinearGradient(x, bodyY, x + w * 0.22, bodyY);
        leftPlum.addColorStop(0, 'rgba(68, 20, 48, 0.38)');
        leftPlum.addColorStop(1, 'rgba(68, 20, 48, 0)');
        targetCtx.fillStyle = leftPlum;
        targetCtx.fillRect(x, bodyY, w * 0.22, bodyH * 0.50);

        const lowerPlum = targetCtx.createLinearGradient(x, bodyY + bodyH * 0.46, x, y + h);
        lowerPlum.addColorStop(0, 'rgba(72, 20, 50, 0)');
        lowerPlum.addColorStop(0.32, 'rgba(68, 18, 48, 0.64)');
        lowerPlum.addColorStop(1, 'rgba(38, 8, 26, 0.88)');
        targetCtx.fillStyle = lowerPlum;
        targetCtx.fillRect(x, bodyY + bodyH * 0.46, w, bodyH * 0.54);
      }

      const hAlpha = isDimBg ? 0.90 : 0.98;
      const hdrGrad = targetCtx.createLinearGradient(x, y, x + w, y);
      hdrGrad.addColorStop(0.00, `rgba(222, 213, 218, ${hAlpha})`);
      hdrGrad.addColorStop(0.12, `rgba(182, 158, 172, ${hAlpha})`);
      hdrGrad.addColorStop(0.24, `rgba(114, 28, 78, ${hAlpha})`);
      hdrGrad.addColorStop(0.44, `rgba(136, 30, 90, ${hAlpha})`);
      hdrGrad.addColorStop(0.60, `rgba(104, 22, 70, ${hAlpha})`);
      hdrGrad.addColorStop(0.75, `rgba(176, 150, 166, ${hAlpha})`);
      hdrGrad.addColorStop(0.88, `rgba(232, 225, 229, ${hAlpha})`);
      hdrGrad.addColorStop(1.00, `rgba(214, 204, 210, ${hAlpha})`);
      targetCtx.fillStyle = hdrGrad;
      targetCtx.fillRect(x, y, w, titleH);

      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(x, y, w, titleH);
      targetCtx.clip();
      for (let sy = 0; sy < titleH; sy += 2) {
        targetCtx.fillStyle = sy % 4 === 0 ? 'rgba(54, 12, 36, 0.24)' : 'rgba(248, 242, 245, 0.14)';
        targetCtx.fillRect(x, y + sy, w, 1);
      }
      for (let hs = 0; hs < 4; hs += 1) {
        const hy = y + ((hs * 5 + (seedOffset % 3)) % Math.max(4, Math.floor(titleH)));
        const hx = x + (((hs * 31 + seedOffset * 11) % 34) / 100) * w;
        const hw = w * (0.36 + ((hs * 17) % 44) / 100);
        targetCtx.fillStyle = 'rgba(248, 242, 245, 0.28)';
        targetCtx.fillRect(hx, hy, hw, 1);
      }
      targetCtx.restore();

      const dotR = Math.max(3.4, titleH * 0.30);
      for (let d = 0; d < 3; d += 1) {
        const bx = x + w - (dotR * 1.65 + d * dotR * 2.55);
        const by = y + titleH * 0.5;
        targetCtx.fillStyle = isDimBg ? 'rgba(238, 230, 235, 0.88)' : '#f4eef2';
        targetCtx.beginPath();
        targetCtx.arc(bx, by, dotR, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.strokeStyle = 'rgba(82, 34, 62, 0.28)';
        targetCtx.lineWidth = 0.8;
        targetCtx.stroke();
      }

      targetCtx.strokeStyle = isDimBg ? 'rgba(232, 224, 229, 0.80)' : '#efe9ed';
      targetCtx.lineWidth = Math.max(2.2, Math.min(3.5, w * 0.008));
      targetCtx.strokeRect(x, y, w, h);

      targetCtx.strokeStyle = 'rgba(52, 14, 36, 0.82)';
      targetCtx.lineWidth = 1.4;
      targetCtx.beginPath();
      targetCtx.moveTo(x + 1, bodyY);
      targetCtx.lineTo(x + w - 1, bodyY);
      targetCtx.stroke();

      return { usedSprite: false, usedOrigCodeSprite: false };
    };

    const drawSpriteTextScanlines = (targetCtx, rx, ry, rw, rh, lightAlpha, darkAlpha) => {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(rx, ry, Math.max(1, rw), Math.max(1, rh));
      targetCtx.clip();
      for (let sy = 0; sy < rh; sy += 2) {
        const isLight = (Math.floor(sy * 0.5) % 2) === 0;
        if (isLight) {
          if (lightAlpha <= 0) continue;
          targetCtx.fillStyle = `rgba(246, 239, 243, ${lightAlpha})`;
        } else {
          if (darkAlpha <= 0) continue;
          targetCtx.fillStyle = `rgba(54, 14, 38, ${darkAlpha})`;
        }
        targetCtx.fillRect(rx, ry + sy, rw, 1);
      }
      targetCtx.restore();
    };

    const drawVintageCrtScanlines = (targetCtx, x, bodyY, w, bodyH, seedOffset = 0) => {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(x + 1, bodyY, Math.max(1, w - 2), bodyH);
      targetCtx.clip();

      for (let sy = 0; sy < bodyH; sy += 2) {
        targetCtx.fillStyle = (Math.floor(sy * 0.5) + seedOffset) % 2 === 0
          ? 'rgba(58, 16, 42, 0.22)'
          : 'rgba(250, 245, 248, 0.24)';
        targetCtx.fillRect(x, bodyY + sy, w, 1);
      }

      for (let bi = 0; bi < 12; bi += 1) {
        const fracY = (((bi * 19 + seedOffset * 13 + (bi % 3) * 5) % 66) + 5) / 100;
        const sy = bodyY + fracY * bodyH;
        const thick = 1.0 + ((bi + seedOffset) % 3) * 0.65;
        const alpha = 0.28 + ((bi * 7 + seedOffset) % 4) * 0.06;
        targetCtx.fillStyle = `rgba(48, 12, 34, ${alpha.toFixed(2)})`;
        targetCtx.fillRect(x, sy, w, thick);
      }

      for (let wi = 0; wi < 8; wi += 1) {
        const fracY = (((wi * 29 + seedOffset * 17 + 7) % 90) + 4) / 100;
        const sy = bodyY + fracY * bodyH;
        const thick = 1.0 + (wi % 2) * 0.9;
        const alpha = 0.45 + (wi % 3) * 0.09;
        targetCtx.fillStyle = `rgba(248, 243, 246, ${alpha.toFixed(2)})`;
        targetCtx.fillRect(x, sy, w, thick);
      }

      targetCtx.fillStyle = 'rgba(64, 20, 46, 0.14)';
      targetCtx.fillRect(x + w * 0.17, bodyY, 1.1, bodyH);
      targetCtx.fillRect(x + w * 0.77, bodyY, 1.1, bodyH);

      targetCtx.restore();
    };

    const drawVintageAlertBody = (targetCtx, x, bodyY, w, bodyH, bigText, seedOffset = 0, usedSprite = false) => {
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

      // Double-bordered dark plum frame & text blended smoothly into the original sprite CRT scanlines
      targetCtx.save();
      if (usedSprite) targetCtx.globalAlpha *= 0.90;
      targetCtx.strokeStyle = '#2a0c1e';
      targetCtx.lineWidth = 2.2;
      targetCtx.strokeRect(bx, by, bw, bh);
      targetCtx.lineWidth = 1.1;
      targetCtx.strokeRect(bx + 3.5, by + 3.5, Math.max(8, bw - 7), Math.max(8, bh - 7));

      targetCtx.fillStyle = '#280b1c';
      targetCtx.fillText(bigText, cxBody, cyBody + 1, Math.max(12, bw - 14));
      targetCtx.restore();

      if (usedSprite) {
        drawSpriteTextScanlines(targetCtx, bx - 2, by - 2, bw + 4, bh + 4, 0.24, 0.16);
      } else {
        drawVintageCrtScanlines(targetCtx, x, bodyY, w, bodyH, seedOffset);
      }
    };

    const drawVintageCodeBody = (targetCtx, x, bodyY, w, bodyH, scrollLines, fontPx, lineH, off = 0, seedOffset = 0, usedSprite = false) => {
      const startLine = Math.floor(scrollLines);
      const fracPx = (scrollLines - startLine) * lineH;
      const padLeft = Math.max(8, Math.round(w * 0.045));
      const indentLeft = padLeft + Math.max(12, Math.round(w * 0.055));
      const padTop = Math.max(6, Math.round(bodyH * 0.06));
      const errHeaderPx = Math.max(10, Math.round(fontPx * 1.12));

      targetCtx.save();
      targetCtx.font = `700 ${errHeaderPx}px "Segoe UI", Tahoma, sans-serif`;
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'top';
      targetCtx.fillStyle = '#260a1a';
      targetCtx.fillText('Error loading operating system ...', x + padLeft, bodyY + padTop, w - padLeft * 2);

      const staticY = bodyY + padTop + errHeaderPx + Math.max(4, Math.round(lineH * 0.28));
      targetCtx.font = `700 ${fontPx}px "Cascadia Code", Consolas, monospace`;
      targetCtx.fillStyle = '#260a1a';
      targetCtx.fillText('Static[', x + padLeft, staticY, w - padLeft * 2);

      const codeTop = staticY + lineH;
      const rows = Math.ceil((bodyY + bodyH - codeTop) / lineH) + 2;

      for (let r = -1; r < rows; r += 1) {
        const idx = ((startLine + r + off) % FAIRY_OS_WINDOW_CODE.length + FAIRY_OS_WINDOW_CODE.length) % FAIRY_OS_WINDOW_CODE.length;
        const ly = codeTop + r * lineH - fracPx;
        if (ly < codeTop - lineH || ly > bodyY + bodyH) continue;
        const txt = FAIRY_OS_WINDOW_CODE[idx];
        const inDarkPlumBottom = (ly - bodyY) > bodyH * 0.62;
        targetCtx.fillStyle = inDarkPlumBottom ? 'rgba(244, 232, 240, 0.82)' : 'rgba(42, 12, 30, 0.88)';
        targetCtx.fillText(txt, x + indentLeft, ly, w - indentLeft - padLeft);
      }
      targetCtx.restore();

      if (usedSprite) {
        drawSpriteTextScanlines(targetCtx, x + padLeft - 2, bodyY + padTop, w - padLeft * 2 + 4, bodyH - padTop, 0.16, 0);
      } else {
        drawVintageCrtScanlines(targetCtx, x, bodyY, w, bodyH, seedOffset);
      }
    };

    // Helper rendering original extracted CRT windows + live exploit text for Stage 0
    const drawFairyStyleCodeWindow = (targetCtx, x, y, w, h, scrollLines, winCfg, elapsedMs, isDimBg = false, dangerMode = false) => {
      const titleH = Math.round(h * 0.17);
      const fontPx = Math.max(9, Math.round(winCfg.centerHero ? sh * 0.036 : isDimBg ? sh * 0.025 : sh * 0.030));
      const lineH = Math.round(fontPx * 1.34);
      const seedOffset = winCfg.off || 0;

      targetCtx.save();
      const glitchSlot = Math.floor(elapsedMs / 360) + seedOffset;
      const glitchWin = !dangerMode && isDimBg && (glitchSlot % 19 === 0);
      const chrome = drawVintageCrtWindowChrome(targetCtx, x, y, w, h, titleH, isDimBg, glitchWin ? 'alert' : 'code', seedOffset);
      if (chrome.usedOrigCodeSprite) {
        targetCtx.restore();
        return;
      }

      targetCtx.beginPath();
      targetCtx.rect(x + 2, y + titleH + 2, Math.max(2, w - 4), Math.max(2, h - titleH - 4));
      targetCtx.clip();

      const bodyY = y + titleH;
      const bodyH = Math.max(4, h - titleH);
      if (glitchWin) {
        const labels = ['404', 'UNKNOWN', 'ERROR'];
        drawVintageAlertBody(targetCtx, x, bodyY, w, bodyH, labels[(seedOffset + glitchSlot) % labels.length], seedOffset, chrome.usedSprite);
      } else {
        drawVintageCodeBody(targetCtx, x, bodyY, w, bodyH, scrollLines, fontPx, lineH, seedOffset, seedOffset, chrome.usedSprite);
      }

      targetCtx.restore();
    };

    // Floating extracted CRT hack OS windows (404 / UNKNOWN / ERROR / live code) overlaid on H.D.D boot video
    const drawHddHackPopupWindow = (targetCtx, win, elapsedSec, popProgress, alpha = 1) => {
      const pu = Math.max(0.01, Math.min(1, popProgress));
      const easeOut = 1 - Math.pow(1 - pu, 3);
      const sx = 0.88 + 0.12 * easeOut;
      const sy = 0.14 + 0.86 * easeOut;
      const cx = win.x + win.w * 0.5;
      const cy = win.y + win.h * 0.5;
      const seedOffset = (win.off || 0) + Math.floor(win.x * 0.1);

      targetCtx.save();
      targetCtx.globalAlpha = Math.max(0, Math.min(1, alpha)) * (0.35 + 0.65 * easeOut);
      targetCtx.translate(cx, cy);
      targetCtx.scale(sx, sy);
      targetCtx.translate(-cx, -cy);

      const isAlert = win.kind === 'alert';
      const titleH = Math.round(win.h * 0.17);
      const chrome = drawVintageCrtWindowChrome(targetCtx, win.x, win.y, win.w, win.h, titleH, false, isAlert ? 'alert' : 'code', seedOffset);

      targetCtx.beginPath();
      targetCtx.rect(win.x + 2, win.y + titleH + 2, Math.max(2, win.w - 4), Math.max(2, win.h - titleH - 4));
      targetCtx.clip();

      const bodyY = win.y + titleH;
      const bodyH = Math.max(4, win.h - titleH);
      if (isAlert) {
        drawVintageAlertBody(targetCtx, win.x, bodyY, win.w, bodyH, win.bigText, seedOffset, chrome.usedSprite);
      } else {
        const fontPx = Math.max(9, Math.round(bodyH * 0.082));
        const lineH = Math.round(fontPx * 1.36);
        const scrollLines = elapsedSec * (win.spd || 7.2);
        drawVintageCodeBody(targetCtx, win.x, bodyY, win.w, bodyH, scrollLines, fontPx, lineH, win.off || 0, seedOffset, chrome.usedSprite);
      }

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
        hackCascadeStarted = startYoukaiHackCascadeAudio();
        if (!hackCascadeStarted) {
          playYoukaiBootTone('hack-enter', 0);
        }
      }
      const tickBucket = Math.floor(elapsedMs / 65);
      if (tickBucket !== lastCodeTick) {
        lastCodeTick = tickBucket;
        if (!hackCascadeStarted) playYoukaiBootTone('code', tickBucket);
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
        if (!hackCascadeStarted) playYoukaiBootTone('static-hit', activeGlitchIdx);
      }

      const inGlitch = activeGlitchIdx !== -1;
      const inCollapse = elapsedMs >= 2450;
      const frameBucket = Math.floor(elapsedMs / 50);
      const vHoldJitterY = inGlitch ? Math.sin(frameBucket * 2.9 + activeGlitchIdx) * (vh * 0.008) : 0;
      const vHoldJitterX = inGlitch ? ((frameBucket % 2 === 0 ? 1 : -1) * vw * 0.004) : 0;

      if (sctx) {
        sctx.save();
        sctx.clearRect(0, 0, sw, sh);

        // Warm lit wine-plum CRT phosphor backdrop matching 81b9e6f4.jpg timer screen with soft dark corners
        const bg = sctx.createRadialGradient(sw * 0.5, sh * 0.5, sh * 0.08, sw * 0.5, sh * 0.5, sw * 0.74);
        bg.addColorStop(0.00, inGlitch ? '#8c2460' : '#7e2056');
        bg.addColorStop(0.52, '#631643');
        bg.addColorStop(0.82, '#3d0b28');
        bg.addColorStop(1.00, '#18030f');
        sctx.fillStyle = bg;
        sctx.fillRect(0, 0, sw, sh);

        for (let sy = 0; sy < sh; sy += 3) {
          sctx.fillStyle = (sy % 6 === 0) ? 'rgba(236, 164, 204, 0.08)' : 'rgba(28, 4, 18, 0.22)';
          sctx.fillRect(0, sy, sw, 1);
        }

        if (inCollapse) {
          const cu = Math.min(1, (elapsedMs - 2450) / 200);
          const sy = Math.max(0.015, 1 - cu * 0.985);
          sctx.translate(0, sh * 0.5);
          sctx.scale(1, sy);
          sctx.translate(0, -sh * 0.5);
        }

        // Layer A: Fullscreen rapid-scrolling glowing milky rose-white CRT kernel code (matching timer numeral glow)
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
        sctx.shadowColor = 'rgba(228, 64, 150, 0.55)';
        sctx.shadowBlur = 8;
        const glitchAmp = inGlitch ? 0.55 : 0;
        for (let r = -1; r < bgRows; r += 1) {
          const idx = ((bgStart + r) % FAIRY_OS_WINDOW_CODE.length + FAIRY_OS_WINDOW_CODE.length) % FAIRY_OS_WINDOW_CODE.length;
          const ly = r * bgLineH - bgFrac;
          const wobbleX = Math.sin(r * 1.7 + frameBucket) * (2.5 + glitchAmp * 11);
          const bright = ((r + bgStart) % 3 === 0);
          sctx.fillStyle = bright ? 'rgba(250, 232, 242, 0.52)' : 'rgba(226, 172, 204, 0.34)';
          sctx.fillText(FAIRY_OS_WINDOW_CODE[idx], sw * 0.03 + wobbleX, ly);
        }
        sctx.restore();

        // Layer B: Progressive cascading CRT terminal windows popping & stacking until screen is blanketed
        for (let wi = 0; wi < CODE_WINDOWS.length; wi += 1) {
          const wc = CODE_WINDOWS[wi];
          const spawnMs = wc.spawnMs || 0;
          if (elapsedMs < spawnMs) continue;
          const popKey = 'hack_' + wi;
          if (!hddPopPlayed.has(popKey)) {
            hddPopPlayed.add(popKey);
            if (!hackCascadeStarted) playYoukaiBootTone('pop', wi);
          }
          const winAge = elapsedMs - spawnMs;
          const pu = Math.min(1, winAge / 135);
          const easeOut = 1 - Math.pow(1 - pu, 3);
          const sx = 0.86 + 0.14 * easeOut;
          const sy = 0.18 + 0.82 * easeOut;
          const isBg = !wc.hero && !wc.centerHero;
          const wx = wc.x * sw;
          const wy = wc.y * sh;
          const ww = wc.w * sw;
          const wh = wc.h * sh;
          const cx = wx + ww * 0.5;
          const cy = wy + wh * 0.5;
          sctx.save();
          sctx.translate(cx, cy);
          sctx.scale(sx, sy);
          sctx.translate(-cx, -cy);
          sctx.globalAlpha = 0.35 + 0.65 * easeOut;
          // Deep stacking drop shadow so each new window visibly layers over previous ones
          sctx.fillStyle = 'rgba(6, 0, 4, 0.58)';
          sctx.fillRect(wx + 6, wy + 8, ww, wh);
          drawFairyStyleCodeWindow(sctx, wx, wy, ww, wh, (winAge * 0.001) * wc.spd * 7.8, wc, winAge, isBg, true);
          sctx.restore();
        }

        // Layer C: Horizontal CRT tracking shear + warm lit plum glitch band + glowing milky rose-white 404/YOUKAI text (matching 81b9e6f4.jpg)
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
              sctx.fillStyle = '#2a071a';
              sctx.fillRect(0, sliceY, sw, sliceH);
              sctx.drawImage(glitchTmpCanvas, 0, sliceY, sw, sliceH, shiftX, sliceY, sw, sliceH);
            }
          }

          sctx.save();
          const flashWords = ['BREACH', '404', 'YOUKAI'];
          const word = flashWords[activeGlitchIdx % flashWords.length];
          const gx = sw * 0.5 + (frameBucket % 2 === 0 ? -4 : 4);
          const gy = sh * 0.5;
          const bw = sw * 0.44;
          const bh = sh * 0.34;
          const bx = gx - bw * 0.5;
          const by = gy - bh * 0.5;

          sctx.fillStyle = 'rgba(112, 26, 74, 0.82)';
          sctx.fillRect(bx, by, bw, bh);
          sctx.strokeStyle = 'rgba(246, 226, 238, 0.80)';
          sctx.lineWidth = 2.4;
          sctx.strokeRect(bx, by, bw, bh);
          sctx.lineWidth = 1.2;
          sctx.strokeRect(bx + 5, by + 5, bw - 10, bh - 10);

          sctx.font = `900 ${Math.round(sh * 0.22)}px "Impact", "Arial Black", sans-serif`;
          sctx.textAlign = 'center';
          sctx.textBaseline = 'middle';
          sctx.shadowColor = '#d63689';
          sctx.shadowBlur = 16;
          sctx.fillStyle = '#fbf0f6';
          sctx.fillText(word, gx, gy);
          sctx.shadowBlur = 0;

          sctx.fillStyle = 'rgba(92, 20, 60, 0.28)';
          for (let sy = by; sy < by + bh; sy += 3) {
            sctx.fillRect(bx, sy, bw, 1.3);
          }
          sctx.restore();
        }

        if (inCollapse) {
          const cu = Math.min(1, (elapsedMs - 2450) / 200);
          sctx.fillStyle = `rgba(126, 32, 86, ${(0.35 + cu * 0.55).toFixed(2)})`;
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
      setHudPct(14 + u * 14, 'YOUKAI.OS // XÂM NHẬP CỬA SỔ MÃ NGUỒN');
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

    // Predatory murky CRT Youkai Eye emblem with abyssal tendrils, predatory pupil contraction, gaze tracking & tearing eyelids
    const drawLethalYoukaiEye = (targetCtx, cx, cy, eyeR, phaseU, rotRad, impactAmt = 0, opts = null) => {
      const pupilScale = opts && Number.isFinite(opts.pupilScale) ? Math.max(0.2, opts.pupilScale) : 1;
      const lookX = opts && Number.isFinite(opts.lookX) ? opts.lookX : 0;
      const lookY = opts && Number.isFinite(opts.lookY) ? opts.lookY : 0;
      const lidOpen = opts && Number.isFinite(opts.lidOpen) ? Math.max(0.02, Math.min(1, opts.lidOpen)) : 1;
      const abyssIntensity = opts && Number.isFinite(opts.abyssIntensity) ? Math.max(0, Math.min(1, opts.abyssIntensity)) : 0;

      const chOff = 3 + impactAmt * 14 + abyssIntensity * 10;
      const snap = Math.max(0, Math.min(1, phaseU));

      targetCtx.save();

      // Dark abyssal fracture tendrils creeping behind crown under horror climax
      if (abyssIntensity > 0.02) {
        targetCtx.save();
        for (let ti = 0; ti < 8; ti += 1) {
          const baseAng = rotRad * 0.35 + (ti * Math.PI * 2) / 8 + (ti % 2) * 0.19;
          const maxLen = eyeR * (1.85 + abyssIntensity * 0.85);
          targetCtx.beginPath();
          targetCtx.moveTo(cx + Math.cos(baseAng) * eyeR * 0.92, cy + Math.sin(baseAng) * eyeR * 0.92);
          for (let seg = 1; seg <= 3; seg += 1) {
            const f = seg / 3;
            const d = eyeR * 0.92 + (maxLen - eyeR * 0.92) * f;
            const jag = Math.sin(ti * 4.1 + seg * 2.7) * eyeR * 0.14;
            const a = baseAng + (jag / Math.max(1, d));
            targetCtx.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
          }
          targetCtx.strokeStyle = '#090004';
          targetCtx.lineWidth = Math.max(3, eyeR * 0.048);
          targetCtx.lineCap = 'round';
          targetCtx.stroke();
          targetCtx.strokeStyle = `rgba(110, 12, 60, ${(0.55 * abyssIntensity).toFixed(2)})`;
          targetCtx.lineWidth = Math.max(1.2, eyeR * 0.018);
          targetCtx.stroke();
        }
        targetCtx.restore();
      }

      // Subdued chromatic crown echoes under impact
      targetCtx.save();
      targetCtx.globalAlpha = 0.42 + abyssIntensity * 0.14;
      drawConcaveStarCrown(targetCtx, cx - chOff, cy, eyeR * 1.46, eyeR * 0.96, rotRad, '#c42472', 'rgba(168, 24, 96, 0.28)');
      targetCtx.globalAlpha = 0.56 + abyssIntensity * 0.16;
      drawConcaveStarCrown(targetCtx, cx + chOff * 0.8, cy, eyeR * 1.46, eyeR * 0.96, rotRad, '#56082f', 'rgba(86, 8, 47, 0.38)');
      targetCtx.restore();

      // Deep dark black-plum aura cradling crown
      const eyeAura = targetCtx.createRadialGradient(cx, cy, eyeR * 0.4, cx, cy, eyeR * (1.85 + abyssIntensity * 0.25));
      eyeAura.addColorStop(0, `rgba(168, 24, 96, ${(0.32 + abyssIntensity * 0.16).toFixed(2)})`);
      eyeAura.addColorStop(0.55, 'rgba(16, 1, 8, 0.90)');
      eyeAura.addColorStop(1, 'transparent');
      targetCtx.fillStyle = eyeAura;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, eyeR * (1.85 + abyssIntensity * 0.25), 0, Math.PI * 2);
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

      // Clipped iris & predatory contracting pupil inside unlined sclera
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, scleraR, 0, Math.PI * 2);
      targetCtx.clip();

      const irisPulse = 0.90 + (1 - snap) * 0.12;
      const irisScale = irisPulse * (0.92 + Math.min(1.4, pupilScale) * 0.08);
      const ix = cx + lookX;
      const iy = cy + lookY;
      const drawEyeRing = (ratio, color) => {
        targetCtx.fillStyle = color;
        targetCtx.beginPath();
        targetCtx.arc(ix, iy, scleraR * ratio, 0, Math.PI * 2);
        targetCtx.fill();
      };
      drawEyeRing((32 / 47.5) * irisScale, '#b56891');
      drawEyeRing((24 / 47.5) * irisScale, '#dfd0d9');
      drawEyeRing((23 / 47.5) * irisScale, '#882458');
      drawEyeRing((15.8 / 47.5) * irisPulse * pupilScale, abyssIntensity > 0.2 ? '#230314' : '#460b2a');

      // Bottom-right murky circular specular highlight matching canonical Youkai icon
      targetCtx.fillStyle = '#e8dce3';
      targetCtx.beginPath();
      targetCtx.arc(cx + lookX * 0.45 + scleraR * 0.38, cy + lookY * 0.45 + scleraR * 0.43, scleraR * (11 / 47.5), 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();

      // Sinister tearing-open upper & lower dark eyelids during predator entrance
      if (lidOpen < 0.99) {
        const lidW = eyeR * 1.75;
        const lidH = eyeR * 1.65;
        const slitY = eyeR * 1.15 * lidOpen;

        targetCtx.save();
        targetCtx.fillStyle = '#060003';
        // Upper eyelid curve
        targetCtx.beginPath();
        targetCtx.moveTo(cx - lidW, cy - lidH);
        targetCtx.lineTo(cx + lidW, cy - lidH);
        targetCtx.lineTo(cx + lidW, cy - slitY * 0.18);
        targetCtx.quadraticCurveTo(cx, cy - slitY * 1.65, cx - lidW, cy - slitY * 0.18);
        targetCtx.closePath();
        targetCtx.fill();

        // Lower eyelid curve
        targetCtx.beginPath();
        targetCtx.moveTo(cx - lidW, cy + lidH);
        targetCtx.lineTo(cx + lidW, cy + lidH);
        targetCtx.lineTo(cx + lidW, cy + slitY * 0.18);
        targetCtx.quadraticCurveTo(cx, cy + slitY * 1.65, cx - lidW, cy + slitY * 0.18);
        targetCtx.closePath();
        targetCtx.fill();

        if (lidOpen < 0.88) {
          targetCtx.strokeStyle = 'rgba(216, 48, 128, 0.85)';
          targetCtx.lineWidth = Math.max(1.8, eyeR * 0.028);
          targetCtx.beginPath();
          targetCtx.moveTo(cx - lidW * 0.85, cy - slitY * 0.16);
          targetCtx.quadraticCurveTo(cx, cy - slitY * 1.60, cx + lidW * 0.85, cy - slitY * 0.16);
          targetCtx.stroke();
          targetCtx.beginPath();
          targetCtx.moveTo(cx - lidW * 0.85, cy + slitY * 0.16);
          targetCtx.quadraticCurveTo(cx, cy + slitY * 1.60, cx + lidW * 0.85, cy + slitY * 0.16);
          targetCtx.stroke();
        }
        targetCtx.restore();
      }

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
        // Beat 4 (4250ms..5550ms): 4-beat horror choreography via sctx + compositeCrtTelevision (suction & blackout -> jumpscare eyelid tear -> lens lunge -> dark collapse)
        const burstU = Math.min(1, (orbElapsed - 4250) / 1300);
        let crtOverexposure = 0.16;

        if (sctx) {
          const scx = sw * 0.5;
          const scy = sh * 0.5;
          sctx.save();
          sctx.clearRect(0, 0, sw, sh);

          if (burstU < 0.10) {
            // 4A-1: Violent implosion pinch into black core
            const impU = burstU / 0.10;
            const shake = Math.sin(burstU * 95) * (7 * impU);
            sctx.translate(shake, -shake * 0.65);
            sctx.fillStyle = '#050002';
            sctx.fillRect(-16, -16, sw + 32, sh + 32);

            const shrinkR = sh * (0.34 * (1 - impU * 0.72));
            const impGlow = sctx.createRadialGradient(scx, scy, 2, scx, scy, shrinkR * 1.4);
            impGlow.addColorStop(0, '#c42472');
            impGlow.addColorStop(0.5, '#5e0a34');
            impGlow.addColorStop(1, 'transparent');
            sctx.fillStyle = impGlow;
            sctx.beginPath();
            sctx.arc(scx, scy, shrinkR * 1.4, 0, Math.PI * 2);
            sctx.fill();

            sctx.strokeStyle = 'rgba(140, 22, 80, 0.62)';
            sctx.lineWidth = 1.8;
            for (let ri = 0; ri < 18; ri += 1) {
              const ang = (ri * Math.PI * 2) / 18;
              const d0 = sw * (0.58 - impU * 0.45);
              const d1 = shrinkR * 0.35;
              sctx.beginPath();
              sctx.moveTo(scx + Math.cos(ang) * d0, scy + Math.sin(ang) * d0);
              sctx.lineTo(scx + Math.cos(ang) * d1, scy + Math.sin(ang) * d1);
              sctx.stroke();
            }
          } else if (burstU < 0.15) {
            // 4A-2 (~65ms): Dead Blackout Cut leaving only a trembling horizontal CRT tear before jumpscare
            crtOverexposure = 0.04;
            sctx.fillStyle = '#020001';
            sctx.fillRect(0, 0, sw, sh);
            const slitJitter = Math.sin(orbElapsed * 0.9) * 2.2;
            sctx.fillStyle = 'rgba(196, 36, 114, 0.85)';
            sctx.fillRect(sw * 0.06, scy + slitJitter - 1.5, sw * 0.88, 3);
            sctx.fillStyle = '#e8dce3';
            sctx.fillRect(sw * 0.24, scy + slitJitter - 0.5, sw * 0.52, 1.2);
          } else if (burstU < 0.58) {
            // 4B: Jumpscare slam + tearing eyelids + predatory pinpoint pupil contraction + 2 phantom echoes + VHS tear stings
            const detU = (burstU - 0.15) / 0.43;
            const slamU = Math.min(1, detU / 0.16);
            const lidOpen = Math.min(1, 0.06 + Math.pow(Math.min(1, detU / 0.21), 0.75) * 0.94);
            const inSting1 = Math.abs(detU - 0.36) < 0.04;
            const inSting2 = Math.abs(detU - 0.72) < 0.04;
            const glitchBurstActive = detU < 0.28 || inSting1 || inSting2;
            crtOverexposure = glitchBurstActive ? 0.30 : 0.16;

            const camShake = Math.max(2, (1 - detU) * 22) + ((inSting1 || inSting2) ? 10 : 0);
            const sx = Math.sin(orbElapsed * 0.31) * camShake;
            const sy = Math.cos(orbElapsed * 0.37) * camShake * 0.82;
            sctx.translate(sx, sy);

            const bgDet = sctx.createRadialGradient(scx, scy, sh * 0.04, scx, scy, sw * 0.76);
            bgDet.addColorStop(0, '#240212');
            bgDet.addColorStop(0.45, '#0c0006');
            bgDet.addColorStop(1, '#030002');
            sctx.fillStyle = bgDet;
            sctx.fillRect(-24, -24, sw + 48, sh + 48);

            for (let si = 0; si < SMOKE_PUFFS.length; si += 1) {
              const sp = SMOKE_PUFFS[si];
              const smx = scx + sp.ax * sw + Math.sin(rotSec * sp.speed + sp.ph) * sw * 0.06;
              const smy = scy + sp.ay * sh + Math.cos(rotSec * sp.speed * 0.8 + sp.ph) * sh * 0.08;
              const smr = sw * sp.rx;
              const sg = sctx.createRadialGradient(smx, smy, smr * 0.08, smx, smy, smr);
              sg.addColorStop(0, sp.dark ? 'rgba(4, 0, 2, 0.84)' : 'rgba(120, 12, 64, 0.14)');
              sg.addColorStop(1, 'transparent');
              sctx.fillStyle = sg;
              sctx.beginPath();
              sctx.arc(smx, smy, smr, 0, Math.PI * 2);
              sctx.fill();
            }

            // Jagged abyssal crack veins across background
            sctx.strokeStyle = 'rgba(130, 16, 72, 0.36)';
            sctx.lineWidth = 1.6;
            for (let ci = 0; ci < 10; ci += 1) {
              const ca = ci * ((Math.PI * 2) / 10) + 0.15;
              sctx.beginPath();
              sctx.moveTo(scx, scy);
              sctx.lineTo(scx + Math.cos(ca + 0.06) * sw * 0.32, scy + Math.sin(ca + 0.06) * sw * 0.32);
              sctx.lineTo(scx + Math.cos(ca - 0.04) * sw * 0.65, scy + Math.sin(ca - 0.04) * sw * 0.65);
              sctx.stroke();
            }

            const rot4B = (1 - Math.min(1, detU * 1.25)) * 1.65;
            const eyeR = sh * (0.62 - Math.pow(slamU, 0.7) * 0.19);
            const pupilScale = (detU < 0.22 ? (1.14 - (detU / 0.22) * 0.56) : 0.58) + Math.sin(orbElapsed * 0.42) * 0.03;
            const lookDecay = Math.max(0, 1 - detU / 0.45);
            const lookX = Math.sin(detU * 19.0) * eyeR * 0.11 * lookDecay;
            const lookY = Math.cos(detU * 14.0) * eyeR * 0.07 * lookDecay;

            // 2 ghostly counter-rotating phantom crowns behind the real eye
            sctx.save();
            sctx.globalAlpha = 0.22;
            drawConcaveStarCrown(sctx, scx, scy, eyeR * 1.72, eyeR * 1.12, -rot4B * 1.6, '#9e195a', 'rgba(38, 2, 20, 0.35)');
            sctx.globalAlpha = 0.15;
            drawConcaveStarCrown(sctx, scx, scy, eyeR * 1.88, eyeR * 1.22, rot4B * 0.7 + 0.3, '#c42472', null);
            sctx.restore();

            // 22 dark triangular glass shrapnel shards flying outward
            for (let si = 0; si < 22; si += 1) {
              const ang = si * ((Math.PI * 2) / 22) + (si % 3) * 0.14;
              const speedMult = 0.65 + (si % 5) * 0.22;
              const dist = sh * 0.18 + sw * 0.56 * detU * speedMult;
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
              sctx.fillStyle = '#0d0006';
              sctx.fill();
              sctx.strokeStyle = 'rgba(168, 32, 98, 0.54)';
              sctx.lineWidth = 1.6;
              sctx.stroke();
              sctx.restore();
            }

            // Main Youkai Eye slamming open & locking onto viewer
            drawLethalYoukaiEye(sctx, scx, scy, eyeR, detU, rot4B, (1 - detU * 0.5) + ((inSting1 || inSting2) ? 0.55 : 0), {
              pupilScale,
              lookX,
              lookY,
              lidOpen,
              abyssIntensity: 0.9,
            });

            // Creeping peripheral darkness closing in from edges
            const edgeChoke = sctx.createRadialGradient(scx, scy, eyeR * 0.85, scx, scy, sw * 0.62);
            edgeChoke.addColorStop(0, 'transparent');
            edgeChoke.addColorStop(0.65, 'rgba(8, 0, 4, 0.42)');
            edgeChoke.addColorStop(1, 'rgba(3, 0, 2, 0.92)');
            sctx.fillStyle = edgeChoke;
            sctx.fillRect(-24, -24, sw + 48, sh + 48);

            // Ghostly hidden 'YOUKAI' / '404' sting + horizontal VHS frame tearing
            if (glitchBurstActive) {
              if (inSting1 || inSting2) {
                sctx.save();
                sctx.font = `900 ${Math.round(sh * 0.16)}px "Impact", "Arial Black", sans-serif`;
                sctx.textAlign = 'center';
                sctx.textBaseline = 'middle';
                sctx.fillStyle = 'rgba(168, 24, 96, 0.34)';
                sctx.fillText(inSting1 ? 'YOUKAI' : '404', scx + (inSting1 ? -sw * 0.24 : sw * 0.25), scy + (inSting1 ? sh * 0.22 : -sh * 0.20));
                sctx.restore();
              }
              if (gctx) {
                gctx.clearRect(0, 0, sw, sh);
                gctx.drawImage(sceneCanvas, 0, 0);
                const sliceCount = 5;
                for (let si = 0; si < sliceCount; si += 1) {
                  const sySlice = Math.floor(((si * 1.7 + detU * 11) % 1) * (sh * 0.85));
                  const shSlice = Math.round(sh * (0.045 + (si % 3) * 0.03));
                  const shift = Math.sin(si * 3.1 + orbElapsed * 0.12) * sw * 0.065;
                  sctx.fillStyle = '#040002';
                  sctx.fillRect(0, sySlice, sw, shSlice);
                  sctx.drawImage(glitchTmpCanvas, 0, sySlice, sw, shSlice, shift, sySlice, sw, shSlice);
                }
              }
            }
          } else if (burstU < 0.86) {
            // 4C: Sudden final lens lunge where expanding black pupil swallows the frame + heavy tear
            const lungeU = (burstU - 0.58) / 0.28;
            crtOverexposure = 0.22 + lungeU * 0.16;
            const tremor = 10 + lungeU * 14;
            sctx.translate(Math.sin(orbElapsed * 0.45) * tremor, Math.cos(orbElapsed * 0.51) * tremor * 0.8);

            sctx.fillStyle = '#070004';
            sctx.fillRect(-28, -28, sw + 56, sh + 56);

            const eyeR = sh * (0.43 + lungeU * lungeU * 0.53);
            const pupilScale = 0.60 + Math.pow(lungeU, 1.3) * 1.85;
            drawLethalYoukaiEye(sctx, scx, scy, eyeR, 0.95, lungeU * 0.42, 0.8 + lungeU * 0.4, {
              pupilScale,
              lookX: 0,
              lookY: 0,
              lidOpen: 1,
              abyssIntensity: 1,
            });

            if (gctx) {
              gctx.clearRect(0, 0, sw, sh);
              gctx.drawImage(sceneCanvas, 0, 0);
              for (let si = 0; si < 4; si += 1) {
                const sySlice = Math.floor(((si * 0.23 + lungeU * 2.9) % 1) * (sh * 0.88));
                const shSlice = Math.round(sh * 0.06);
                const shift = (si % 2 === 0 ? 1 : -1) * sw * (0.04 + lungeU * 0.06);
                sctx.fillStyle = '#040002';
                sctx.fillRect(0, sySlice, sw, shSlice);
                sctx.drawImage(glitchTmpCanvas, 0, sySlice, sw, shSlice, shift, sySlice, sw, shSlice);
              }
            }
          } else {
            // 4D: Dark burned-plum spiral collapse into 6.24s wireframe tunnel
            const colU = (burstU - 0.86) / 0.14;
            crtOverexposure = 0.14 * (1 - colU);
            const fg = sctx.createRadialGradient(scx, scy, sh * 0.02, scx, scy, sw * 0.72);
            fg.addColorStop(0, '#7a1246');
            fg.addColorStop(0.38, '#14010a');
            fg.addColorStop(1, '#040002');
            sctx.fillStyle = fg;
            sctx.fillRect(0, 0, sw, sh);

            sctx.strokeStyle = 'rgba(196, 36, 114, 0.45)';
            sctx.lineWidth = 2;
            for (let k = 0; k < 8; k += 1) {
              const a = (k * Math.PI) / 4 + colU * 2.2;
              sctx.beginPath();
              sctx.moveTo(scx, scy);
              sctx.lineTo(scx + Math.cos(a) * sw * (0.9 - colU * 0.6), scy + Math.sin(a) * sw * (0.9 - colU * 0.6));
              sctx.stroke();
            }
            sctx.fillStyle = `rgba(4, 0, 2, ${(colU * 0.85).toFixed(2)})`;
            sctx.fillRect(0, 0, sw, sh);
          }

          sctx.restore();
        }

        compositeCrtTelevision(vx, cyTop, vw, cH, nowMs, crtOverexposure, 1);
        drawLetterboxBars(vx, vy, vw, vh);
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
      g.addColorStop(0.55, '#7a1246');
      g.addColorStop(1, '#0d0107');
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
      if (stage === 'video-counter') {
        if (t >= T_COUNTER_END_S) videoVolFactor = 0;
        else if (t >= T_COUNTER_END_S - 0.035) videoVolFactor = Math.max(0, (T_COUNTER_END_S - t) / 0.035);
        else videoVolFactor = 1;
      } else if (stage === 'video-pre') {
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
      if (youkaiHackCascadeGain && youkaiAudioCtx) {
        try { youkaiHackCascadeGain.gain.setValueAtTime(baseVol, youkaiAudioCtx.currentTime); } catch {}
      }
      if (youkaiHackCascadeEl) {
        try { youkaiHackCascadeEl.volume = baseVol; } catch {}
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

        if (stage === 'video-counter') {
          if (!videoCounterStarted) {
            videoCounterStarted = true;
            startBootVideoWithFallback(0.18);
          }
          setHudPct((Math.min(T_COUNTER_END_S, t) / T_COUNTER_END_S) * 14, 'H.D.D // ĐANG ĐỒNG BỘ MÃ HÓA...');
          if (t >= T_COUNTER_END_S || (nowMs - stageStartMs) >= 2600) {
            try { videoEl.pause(); } catch {}
            stage = 'hack-code';
            stageStartMs = nowMs;
          }
        } else if (stage === 'hack-code') {
          drawHackCodeStage(nowMs - stageStartMs, nowMs, vx, cyTop, vw, cH, vy, vh);
          if (!videoPreStarted && (nowMs - stageStartMs) >= HACK_DURATION_MS - 30) {
            videoPreStarted = true;
            startBootVideoWithFallback(2.04);
          }
          if (nowMs - stageStartMs >= HACK_DURATION_MS) {
            stage = 'video-pre';
            stageStartMs = nowMs;
            if (!videoPreStarted) {
              videoPreStarted = true;
              startBootVideoWithFallback(2.04);
            }
          }
        } else if (stage === 'video-pre') {
          const preElapsed = nowMs - stageStartMs;
          // 120ms glowing slit cross-dissolve into boot.webm's post-counter error cascade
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

          // Frame LOADING ERROR cleanly at 2.78s..4.28s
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

          setHudPct(28 + Math.max(0, Math.min(1, (t - 2.0) / (T_BAR_CUTOFF_S - 2.0))) * 10, 'YOUKAI.OS // CHIẾM QUYỀN CỬA SỔ H.D.D');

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
          // 10 cascading standard-ratio (~2.05:1) windows in asymmetric diagonal left & right clusters (keeping H.D.D center clear)
          const HDD_POST_POPUPS = [
            { id: 'postL0', t0: 6.72, t1: 12.15, kind: 'code', x: 0.015, y: 0.07, w: 0.22, h: 0.19, off: 0, spd: 8.2 },
            { id: 'postL1', t0: 6.96, t1: 12.05, kind: 'alert', bigText: '404', x: 0.065, y: 0.21, w: 0.21, h: 0.185 },
            { id: 'postL2', t0: 7.22, t1: 11.95, kind: 'code', x: 0.040, y: 0.36, w: 0.23, h: 0.20, off: 5, spd: 9.0 },
            { id: 'postL3', t0: 7.65, t1: 11.85, kind: 'alert', bigText: 'ERROR', x: 0.085, y: 0.54, w: 0.21, h: 0.185 },
            { id: 'postL4', t0: 8.15, t1: 11.75, kind: 'code', x: 0.150, y: 0.70, w: 0.23, h: 0.20, off: 11, spd: 8.5 },
            { id: 'postR0', t0: 7.10, t1: 12.10, kind: 'code', x: 0.61, y: 0.06, w: 0.22, h: 0.19, off: 3, spd: 7.8 },
            { id: 'postR1', t0: 7.45, t1: 12.00, kind: 'alert', bigText: '404', x: 0.72, y: 0.18, w: 0.23, h: 0.20 },
            { id: 'postR2', t0: 7.90, t1: 11.90, kind: 'code', x: 0.69, y: 0.36, w: 0.22, h: 0.19, off: 8, spd: 9.4 },
            { id: 'postR3', t0: 8.45, t1: 11.80, kind: 'alert', bigText: 'UNKNOWN', x: 0.74, y: 0.52, w: 0.23, h: 0.20 },
            { id: 'postR4', t0: 9.05, t1: 11.70, kind: 'alert', bigText: '404', x: 0.69, y: 0.70, w: 0.24, h: 0.205 },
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
            ctx.save();
            ctx.shadowColor = 'rgba(8, 0, 5, 0.55)';
            ctx.shadowBlur = 10;
            drawHddHackPopupWindow(ctx, {
              ...p,
              x: vx + p.x * vw,
              y: vy + p.y * vh,
              w: p.w * vw,
              h: p.h * vh,
            }, t - p.t0, popProg, fadeOut);
            ctx.restore();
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
      setSpeakerState('');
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

    const sp = (payload.persona === 'youkai' || payload.persona === 'fairy') ? payload.persona : activePersona;
    activeSpeakReqId = Number(payload.reqId) || 0;
    const audio = payload.audio || new Audio(payload.url);
    liveSpeakAudio = audio;
    audio.volume = vol;
    audio.onplaying = () => {
      if (liveSpeakAudio !== audio) return;
      setSpeakerState(sp);
      setTalkingState(true, 25000);
      if (
        phase === 'dock' &&
        (Number(payload.chunkIndex) || 0) === 0 &&
        payload.text &&
        !bubbleEl.dataset.richLock &&
        (bubbleEl.classList.contains('hidden') || bubbleEl.dataset.mode === 'toast' || bubbleEl.dataset.mode === 'turn')
      ) {
        openBubble('toast', payload.text, 10000, { speaker: sp });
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
        setSpeakerState('');
        setTalkingState(false, 0);
      }
    };
    audio.onended = finishOrNext;
    audio.onerror = finishOrNext;
    audio.play().catch(finishOrNext);
  }

  function playLiveSpeakAudio(payload) {
    if (!payload || !payload.url || !prefs.tts || isStandbyPortalOnly()) return;
    if (phase === 'boot' || phase === 'greet' || !dockSettled) {
      pendingSpeakQueue.push(payload);
      if (pendingSpeakQueue.length > 16) pendingSpeakQueue.shift();
      return;
    }

    if (payload.replaceQueue && (Number(payload.chunkIndex) || 0) === 0) {
      stopLiveSpeakAudio(true);
      startSpeakChunkPlayback(payload);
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
    if (autoBriefingDone || butlerPrefs.autoBriefing === false || isStandbyPortalOnly()) return;
    autoBriefingDone = true;
    setTimeout(async () => {
      if (phase !== 'dock' || !dockSettled || isStandbyPortalOnly() || !window.fairyDesktop || !window.fairyDesktop.butlerAction) return;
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

  function setPhase(nextPhase, opts = {}) {
    if ((nextPhase === 'boot' || nextPhase === 'greet') && isStandbyPortalOnly() && !opts?.force) {
      nextPhase = 'dock';
      opts = { ...opts, instant: true };
    }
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
      const shouldAnimateDock = !opts?.instant && !isStandbyPortalOnly() && (prevPhase === 'boot' || prevPhase === 'greet');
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
  function openConversationToast(targetPersona = activePersona) {
    lastInteractionAt = Date.now();
    if (!bubbleEl.classList.contains('hidden')) {
      closeBubble();
      return;
    }
    const target = targetPersona === 'youkai' ? 'youkai' : 'fairy';
    const isAltYoukai = target === 'youkai' && (!isPersonaOwnedLocally('fairy') || target !== activePersona);
    const line = isAltYoukai
      ? YOUKAI_QUIPS[quipIdx++ % YOUKAI_QUIPS.length]
      : (liveState.dialogueQuip || (target === 'youkai' ? YOUKAI_QUIPS[quipIdx++ % YOUKAI_QUIPS.length] : QUIPS[quipIdx++ % QUIPS.length]));
    openBubble('toast', line, 4500, { speaker: target });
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
      openBubble('hybrid', '— Trợ lý Tức thì HDD sẵn sàng. Gõ lệnh ("help", "đọc clipboard", "mở chatgpt", "pomodoro 25") hoặc bấm nút nhanh.');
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
      disarmCorePasteFocus();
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
    disarmCorePasteFocus();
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
  const partnerPetState = { lastAngle: null, accum: 0, windowAt: 0, lastAt: 0 };
  let partnerPokeCount = 0;
  let partnerLastPokeAt = 0;
  let partnerLastClickAt = 0;
  let partnerClickTimer = null;
  let shakeLastDirX = 0;
  let shakeReversals = 0;
  let shakeWindowStartAt = 0;
  let lastShakeTriggerAt = 0;

  async function handleEyeSingleTap(targetPersona = activePersona, chipFn = showCoreChip) {
    const isPartner = targetPersona === partnerPersona && targetPersona !== activePersona;
    const now = Date.now();
    if (isPartner) {
      partnerPokeCount = (now - partnerLastPokeAt < 2500) ? partnerPokeCount + 1 : 1;
      partnerLastPokeAt = now;
    } else {
      pokeCount = (now - lastPokeAt < 2500) ? pokeCount + 1 : 1;
      lastPokeAt = now;
    }
    const curPoke = isPartner ? partnerPokeCount : pokeCount;
    if (curPoke === 3 || (curPoke >= 6 && curPoke % 3 === 0)) {
      const count = curPoke >= 6 ? 6 : 3;
      const res = await runButlerUiAction(
        { action: 'eye-interaction', kind: 'poke', count, persona: targetPersona },
        { openToastIfClosed: true, durationMs: 6500 }
      );
      if (res?.chip) chipFn(res.chip, 2400);
      if (count >= 6) playStateTransition();
      return;
    }
    openConversationToast(targetPersona);
  }

  function handleCircularPetMove(targetEl, st, targetPersona, chipFn, e) {
    const r = targetEl.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy);
    const now = Date.now();
    if (dist >= 16 && dist <= 82) {
      const ang = Math.atan2(dy, dx);
      if (st.lastAngle !== null && now - st.windowAt < 2600) {
        let delta = ang - st.lastAngle;
        if (delta > Math.PI) delta -= 2 * Math.PI;
        if (delta < -Math.PI) delta += 2 * Math.PI;
        st.accum += Math.abs(delta);
        if (st.accum >= 4.6 && now - st.lastAt > 8000) {
          st.lastAt = now;
          st.accum = 0;
          st.windowAt = now;
          runButlerUiAction({ action: 'eye-interaction', kind: 'pet', persona: targetPersona }, { openToastIfClosed: true, durationMs: 6500 })
            .then((res) => { if (res?.chip) chipFn(res.chip, 2400); })
            .catch(() => {});
        }
      } else {
        st.windowAt = now;
        st.accum = 0;
      }
      st.lastAngle = ang;
    } else {
      st.lastAngle = null;
    }
  }

  function resetPortalEdgeDwell() {
    portalDragState.active = false;
    portalDragState.startAt = 0;
    portalDragState.triggered = false;
    if (portalRiftEl && !portalDashActive && !portalArriveActive) {
      portalRiftEl.classList.add('hidden');
      portalRiftEl.style.top = '';
    }
    if (portalFillEl) portalFillEl.style.height = '0%';
  }

  function clearPortalSummonPulse() {
    clearTimeout(portalSummonClearTimer);
    portalSummonClearTimer = null;
    if (portalDockEl) portalDockEl.classList.remove('is-summoning');
    if ($('peer-dock-label')) {
      $('peer-dock-label').textContent = peerState?.peerName ? `Gọi (${peerState.peerName.slice(0, 7)})` : 'Gọi Fairy';
    }
  }

  function startPortalSummonPulse(durationMs = 900) {
    clearTimeout(portalSummonClearTimer);
    if (portalDockEl) portalDockEl.classList.add('is-summoning');
    if ($('peer-dock-label')) $('peer-dock-label').textContent = 'Đang bay...';
    portalSummonClearTimer = setTimeout(() => {
      clearPortalSummonPulse();
    }, Math.max(900, (Number(durationMs) || 380) + 700));
  }

  function stopPortalDashVisual() {
    if (portalDashRaf) cancelAnimationFrame(portalDashRaf);
    portalDashRaf = 0;
    clearTimeout(portalDashFallbackTimer);
    portalDashFallbackTimer = null;
    portalDashActive = false;
    if (!portalArriveActive) portalDashLocalPos = null;
    [coreEl, partnerCoreEl].forEach((el) => {
      if (!el) return;
      el.classList.remove('is-portal-dash', 'is-portal-depart');
      delete el.dataset.dashDir;
    });
    if (portalRiftEl && !portalArriveActive) {
      portalRiftEl.classList.add('hidden');
      portalRiftEl.style.top = '';
    }
    if (portalFillEl && !portalArriveActive) portalFillEl.style.height = '0%';
  }

  function runPortalDepartDash(evt) {
    stopPortalDashVisual();
    if (phase !== 'dock' || !dockSettled) return;
    if (dragState) {
      clearTimeout(dragState.timer);
      dragState = null;
      layerEl.dataset.dragging = '0';
    }
    closeBubble();
    if (wheelOpen) closeRadialWheel();
    playPortalJumpSfx();

    const edge = evt?.exitEdge === 'right' ? 'right' : 'left';
    const safeY = Math.min(0.88, Math.max(0.12, Number(evt?.yRatio) || 0.5));
    const targetY = displayBounds.y + Math.round(displayBounds.height * safeY);
    const pos = ensureDockScreenPos();
    const startX = pos.x;
    const startY = pos.y;
    const endX = edge === 'right' ? (displayBounds.x + displayBounds.width + 28) : (displayBounds.x - 28);
    const dashMs = Math.max(220, Math.min(600, Number(evt?.dashDurationMs) || 380));

    portalDashActive = true;
    const startLocalX = startX - displayBounds.x;
    const startLocalY = startY - displayBounds.y;
    const soloPartnerDash = !isPersonaOwnedLocally(activePersona) && isPersonaOwnedLocally(partnerPersona);
    portalDashLocalPos = {
      x: startLocalX,
      y: startLocalY,
      partnerX: soloPartnerDash ? startLocalX : (startLocalX + partnerSide * DUO_GAP),
    };

    if (portalRiftEl) {
      portalRiftEl.dataset.edge = edge;
      portalRiftEl.style.top = `${Math.round(targetY - displayBounds.y)}px`;
      portalRiftEl.classList.remove('hidden');
    }
    if (portalFillEl) portalFillEl.style.height = '100%';
    if ($('peer-portal-label')) $('peer-portal-label').textContent = edge === 'right' ? 'TRIỆU HỒI ▸' : '◂ TRIỆU HỒI';

    syncWindowLayout();
    setIgnoreMouse(true);

    const dashPartnerToo = evt?.persona === 'both' && isPersonaOwnedLocally(partnerPersona);
    const dashMain = evt?.persona !== partnerPersona || isPersonaOwnedLocally(activePersona);
    const dashTargets = [];
    if (dashMain && coreEl) dashTargets.push(coreEl);
    if (dashPartnerToo && partnerCoreEl) dashTargets.push(partnerCoreEl);
    for (const el of dashTargets) {
      el.classList.remove('is-portal-arrive', 'is-portal-depart');
      el.dataset.dashDir = edge;
      el.classList.add('is-portal-dash');
    }

    let warpTriggered = false;
    const t0 = performance.now();
    const step = (nowTs) => {
      if (!portalDashActive) return;
      const p = Math.min(1, (nowTs - t0) / dashMs);
      const easeX = Math.pow(p, 2.35);
      const easeY = 1 - Math.pow(1 - p, 2);
      const curX = startX + (endX - startX) * easeX;
      const curY = startY + (targetY - startY) * easeY;
      const curLocalX = curX - displayBounds.x;
      const curLocalY = curY - displayBounds.y;
      const partnerLocalX = soloPartnerDash ? curLocalX : (curLocalX + partnerSide * DUO_GAP);
      portalDashLocalPos = { x: curLocalX, y: curLocalY, partnerX: partnerLocalX };
      setCoreCssPos(curLocalX, curLocalY, partnerLocalX, curLocalY);
      if (p >= 0.72 && !warpTriggered) {
        warpTriggered = true;
        for (const el of dashTargets) el.classList.add('is-portal-depart');
      }
      if (p < 1) {
        portalDashRaf = requestAnimationFrame(step);
      } else {
        portalDashRaf = 0;
      }
    };
    portalDashRaf = requestAnimationFrame(step);

    portalDashFallbackTimer = setTimeout(() => {
      stopPortalDashVisual();
      syncWindowLayout();
    }, dashMs + 900);
  }

  function handlePortalEdgeDrag(e, draggedPersona) {
    if (!dragState || !dragState.moved || dragState.portalJumped || !peerState || !peerState.connected) {
      if (portalDragState.active && !portalDragState.triggered) resetPortalEdgeDwell();
      return false;
    }
    const edge = peerState.peerEdge === 'right' ? 'right' : 'left';
    const half = DOCK_SIZE / 2 + 10;
    const nearLeft = e.screenX <= displayBounds.x + 28 || (dockScreenPos.x <= displayBounds.x + half + 6 && e.screenX <= displayBounds.x + 60);
    const nearRight = e.screenX >= displayBounds.x + displayBounds.width - 28 || (dockScreenPos.x >= displayBounds.x + displayBounds.width - half - 6 && e.screenX >= displayBounds.x + displayBounds.width - 60);
    const atEdge = edge === 'left' ? nearLeft : nearRight;

    if (!atEdge) {
      if (portalDragState.active) resetPortalEdgeDwell();
      return false;
    }

    const now = performance.now();
    const yRatio = Math.min(0.88, Math.max(0.12, (dockScreenPos.y - displayBounds.y) / Math.max(1, displayBounds.height)));
    const allowSplitPersona = duoMode || (!isPersonaOwnedLocally(activePersona) && isPersonaOwnedLocally(partnerPersona));
    if (!portalDragState.active) {
      portalDragState.active = true;
      portalDragState.edge = edge;
      portalDragState.yRatio = yRatio;
      portalDragState.startAt = now;
      portalDragState.triggered = false;
      portalDragState.persona = allowSplitPersona ? draggedPersona : 'both';
    }
    const pct = Math.min(1, (now - portalDragState.startAt) / 260);
    if (portalRiftEl) {
      portalRiftEl.dataset.edge = edge;
      portalRiftEl.classList.remove('hidden');
    }
    if (portalFillEl) portalFillEl.style.height = `${Math.round(pct * 100)}%`;

    if (pct >= 1 && !portalDragState.triggered) {
      portalDragState.triggered = true;
      dragState.portalJumped = true;
      layerEl.dataset.dragging = '0';
      const targetEl = draggedPersona === partnerPersona && allowSplitPersona ? partnerCoreEl : coreEl;
      if (targetEl) {
        targetEl.classList.remove('is-portal-arrive');
        targetEl.classList.add('is-portal-depart');
      }
      playPortalJumpSfx();
      const jumpPersona = allowSplitPersona ? draggedPersona : 'both';
      setTimeout(() => {
        if (targetEl) targetEl.classList.remove('is-portal-depart');
        resetPortalEdgeDwell();
        runButlerUiAction({
          action: 'peer-jump',
          persona: jumpPersona,
          fromEdge: edge,
          yRatio,
        }, { openToastIfClosed: true, durationMs: 4200 });
      }, 220);
      return true;
    }
    return false;
  }

  function startCoreDrag(targetEl, sourceKind, e) {
    if (phase !== 'dock' || e.button !== 0) return;
    if (wheelOpen) closeRadialWheel();
    lastInteractionAt = Date.now();
    clearTimeout(singleClickTimer);
    clearTimeout(partnerClickTimer);
    if (dragState && dragState.timer) clearTimeout(dragState.timer);

    const pos = ensureDockScreenPos();
    const state = {
      id: e.pointerId,
      source: sourceKind,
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
    try { targetEl.setPointerCapture(e.pointerId); } catch {}
    setIgnoreMouse(false);
    e.preventDefault();
  }

  coreEl.addEventListener('pointerdown', (e) => startCoreDrag(coreEl, 'main', e));

  coreEl.addEventListener('pointermove', (e) => {
    if (phase !== 'dock') return;
    if (!dragState) {
      const mainPet = { lastAngle: petLastAngle, accum: petAngleAccum, windowAt: petWindowStartAt, lastAt: lastPetTriggerAt };
      handleCircularPetMove(coreEl, mainPet, activePersona, showCoreChip, e);
      petLastAngle = mainPet.lastAngle;
      petAngleAccum = mainPet.accum;
      petWindowStartAt = mainPet.windowAt;
      lastPetTriggerAt = mainPet.lastAt;
      return;
    }

    if (dragState.id !== e.pointerId) return;
    if (!dragState.holdUnlocked) {
      if (Math.hypot(e.screenX - dragState.sx, e.screenY - dragState.sy) > 14) {
        clearTimeout(dragState.timer);
      }
      return;
    }
    if (!prefs.drag || dragState.portalJumped) return;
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
    handlePortalEdgeDrag(e, activePersona);
  });

  coreEl.addEventListener('pointerleave', () => {
    petLastAngle = null;
    petAngleAccum = 0;
  });

  function finishDrag(e) {
    if (!dragState || dragState.id !== e.pointerId) return;
    clearTimeout(dragState.timer);
    const { moved, holdUnlocked, source, portalJumped } = dragState;
    dragState = null;
    layerEl.dataset.dragging = '0';
    if (!portalJumped) resetPortalEdgeDwell();

    if (e.type === 'pointercancel' || portalJumped) {
      syncWindowLayout();
      updateMousePassthrough(e.clientX, e.clientY);
      return;
    }

    if (moved) {
      customPos = { x: dockScreenPos.x, y: dockScreenPos.y };
      writePref(KEYS.pos, customPos);
      syncWindowLayout();
    } else if (!holdUnlocked) {
      armCorePasteFocus(15000);
      const now = performance.now();
      if (source === 'partner') {
        if (now - partnerLastClickAt <= DBL_CLICK_MS) {
          partnerLastClickAt = 0;
          clearTimeout(partnerClickTimer);
          runButlerUiAction({ action: 'duo-banter', speak: true }, { openToastIfClosed: true, durationMs: 12000 });
        } else {
          partnerLastClickAt = now;
          clearTimeout(partnerClickTimer);
          partnerClickTimer = setTimeout(() => {
            partnerLastClickAt = 0;
            handleEyeSingleTap(partnerPersona, showPartnerChip);
          }, 280);
        }
      } else if (now - lastShortClickAt <= DBL_CLICK_MS) {
        lastShortClickAt = 0;
        clearTimeout(singleClickTimer);
        executeDoubleClickAction();
      } else {
        lastShortClickAt = now;
        clearTimeout(singleClickTimer);
        singleClickTimer = setTimeout(() => {
          lastShortClickAt = 0;
          handleEyeSingleTap(activePersona, showCoreChip);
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

  if (partnerCoreEl) {
    partnerCoreEl.addEventListener('pointerdown', (e) => startCoreDrag(partnerCoreEl, 'partner', e));
    partnerCoreEl.addEventListener('pointermove', (e) => {
      if (phase !== 'dock' || !isPartnerDisplayedLocally()) return;
      if (!dragState) {
        handleCircularPetMove(partnerCoreEl, partnerPetState, partnerPersona, showPartnerChip, e);
        return;
      }
      if (dragState.id !== e.pointerId) return;
      if (!dragState.holdUnlocked) {
        if (Math.hypot(e.screenX - dragState.sx, e.screenY - dragState.sy) > 14) clearTimeout(dragState.timer);
        return;
      }
      if (!prefs.drag || dragState.portalJumped) return;
      if (!dragState.moved) {
        if (Math.abs(e.screenX - dragState.sx) < 3 && Math.abs(e.screenY - dragState.sy) < 3) return;
        dragState.moved = true;
      }
      dockScreenPos = clampPos(e.screenX - dragState.dx, e.screenY - dragState.dy);
      syncWindowLayout();
      handlePortalEdgeDrag(e, partnerPersona);
    });
    partnerCoreEl.addEventListener('pointerleave', () => {
      partnerPetState.lastAngle = null;
      partnerPetState.accum = 0;
    });
    partnerCoreEl.addEventListener('pointerup', finishDrag);
    partnerCoreEl.addEventListener('pointercancel', finishDrag);
    partnerCoreEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      toggleRadialWheel();
    });
  }

  if (radialWheelEl) {
    radialWheelEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wheel-action]');
      if (!btn) return;
      const act = btn.dataset.wheelAction;
      closeRadialWheel();
      if (act === 'settings') {
        openSettings();
      } else if (act === 'persona') {
        runButlerUiAction({ action: 'set-persona', persona: 'toggle' }, { openToastIfClosed: true, durationMs: 7500 });
      } else if (act === 'vault') {
        vaultDrawerOpen = true;
        openBubble('usage');
        renderVaultUI();
        syncWindowLayout();
        runButlerUiAction({ action: 'peer-vault-refresh' });
      }
    });
  }

  window.addEventListener('pointerdown', (e) => {
    if (wheelOpen && !e.target.closest('#radial-wheel') && !e.target.closest('#core')) {
      closeRadialWheel();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (wheelOpen) closeRadialWheel();
      if (!settingsModal.classList.contains('hidden')) closeSettings();
    }
  });

  // ---------- Drag & Drop Split Hollow Portal (Left = Kho Du Lieu H.D.D, Right = Antigravity Chat) ----------
  const CHAT_DIRECT_MAX_BYTES = 25 * 1024 * 1024;
  let lastDropChipAt = 0;
  let internalVaultDragActive = false;
  let activeNativeDragFromSettings = false;
  let activeHtml5DragFromSettings = false;

  function setDropZoneVisual(on, label = 'THẢ VÀO H.D.D', targetEl = coreEl, chipFn = showCoreChip, side = 'right') {
    if (on) {
      const cleanSide = side === 'left' ? 'left' : 'right';
      const wasHover = Boolean(targetEl && targetEl.dataset.dropHover === '1');
      const prevSide = targetEl ? targetEl.dataset.dropSide : '';
      if (targetEl) {
        targetEl.dataset.dropHover = '1';
        targetEl.dataset.dropSide = cleanSide;
      }
      const now = Date.now();
      if (chipFn && (!wasHover || prevSide !== cleanSide || now - lastDropChipAt > 1200)) {
        lastDropChipAt = now;
        chipFn(label, 2500);
      }
      if (!wasHover) setIgnoreMouse(false);
    } else {
      if (targetEl) {
        delete targetEl.dataset.dropHover;
        delete targetEl.dataset.dropSide;
      }
      lastDropChipAt = 0;
      layerEl.dataset.dropzone = '0';
      if (phase === 'dock' && bubbleEl.classList.contains('hidden') && !wheelOpen && settingsModal.classList.contains('hidden')) {
        setIgnoreMouse(true);
      }
    }
  }

  function resolveDropHalfSide(e, targetEl, fallbackSide = 'right') {
    if (!e || !targetEl) return fallbackSide;
    if (Number(e.clientX) <= 0 && Number(e.clientY) <= 0) return fallbackSide;
    const rect = targetEl.getBoundingClientRect();
    if (!rect || rect.width <= 0) return fallbackSide;
    return e.clientX < (rect.left + rect.width / 2) ? 'left' : 'right';
  }

  function dropHoverLabelForSide(side) {
    if (side === 'left') return '📦 LƯU VÀO KHO H.D.D';
    return butlerPrefs.dropAutoSend ? '💬 THẢ ĐỂ GỬI CHAT' : '💬 DÁN VÀO CHAT';
  }

  function extractDroppedHtmlAssets(htmlStr) {
    const out = { imageUrl: '', imageDataUrl: '', videoUrl: '', linkUrl: '', title: '' };
    if (!htmlStr || typeof htmlStr !== 'string') return out;
    try {
      const doc = new DOMParser().parseFromString(htmlStr, 'text/html');
      const img = doc.querySelector('img[src], img[data-src]');
      if (img) {
        const src = String(img.getAttribute('src') || img.getAttribute('data-src') || '').trim();
        if (/^data:image\//i.test(src)) out.imageDataUrl = src;
        else if (/^https?:\/\//i.test(src)) out.imageUrl = src;
        const alt = String(img.getAttribute('alt') || img.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
        if (alt && !out.title) out.title = alt;
      }
      const vid = doc.querySelector('video[src], video source[src], source[src]');
      if (vid) {
        const vSrc = String(vid.getAttribute('src') || '').trim();
        if (/^https?:\/\//i.test(vSrc)) out.videoUrl = vSrc;
      }
      const a = doc.querySelector('a[href]');
      if (a) {
        const href = String(a.getAttribute('href') || '').trim();
        if (/^https?:\/\//i.test(href)) out.linkUrl = href;
        const linkText = String(a.textContent || '').replace(/\s+/g, ' ').trim();
        if (linkText && linkText !== href) out.title = linkText.slice(0, 120);
      }
    } catch {}
    return out;
  }

  function extractDroppedTransfer(dt) {
    if (!dt) {
      return { files: [], url: '', videoUrl: '', imageUrl: '', imageDataUrl: '', text: '', title: '' };
    }
    const files = Array.from(dt.files || []).slice(0, 8);
    const htmlAssets = extractDroppedHtmlAssets(dt.getData('text/html') || '');
    const mozRaw = dt.getData('text/x-moz-url') || '';
    const mozLines = mozRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const mozUrl = (mozLines[0] && /^https?:\/\//i.test(mozLines[0])) ? mozLines[0] : '';
    const mozTitle = (mozUrl && mozLines[1] && mozLines[1] !== mozUrl) ? mozLines[1] : '';

    const uriRaw = dt.getData('text/uri-list') || '';
    const uriLine = uriRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#') && /^https?:\/\//i.test(l)) || '';

    const txt = (dt.getData('text/plain') || '').trim();
    const plainUrlMatch = txt ? txt.match(/https?:\/\/[^\s"'<>]+/i) : null;
    const plainUrl = plainUrlMatch ? plainUrlMatch[0] : '';

    const url = uriLine || mozUrl || htmlAssets.linkUrl || plainUrl || '';
    const title = mozTitle || htmlAssets.title || '';
    return {
      files,
      url,
      videoUrl: htmlAssets.videoUrl || '',
      imageUrl: htmlAssets.imageUrl || '',
      imageDataUrl: htmlAssets.imageDataUrl || '',
      text: txt,
      title,
    };
  }

  async function storeDropToVault(dt, chipFn) {
    const payload = extractDroppedTransfer(dt);
    const localPaths = [];
    const endpoint = resolveVaultHttpEndpoint();
    const canStreamXhr = Boolean(endpoint.host && endpoint.token);
    const webUploadFiles = [];
    const tempLocalPaths = [];
    const tempDisplayNames = [];

    for (const f of payload.files) {
      const p = resolveLocalDropPath(f);
      if (p) {
        localPaths.push(p);
        continue;
      }
      if (canStreamXhr) {
        webUploadFiles.push(f);
      } else if (f && f.size > 0 && f.size <= CHAT_DIRECT_MAX_BYTES) {
        try {
          const up = await fetch(`/api/drop-upload?name=${encodeURIComponent(f.name || 'dropped.bin')}`, {
            method: 'POST',
            body: f,
          });
          if (up.ok) {
            const resJson = await up.json();
            if (resJson && resJson.ok && resJson.path) {
              tempLocalPaths.push(resJson.path);
              tempDisplayNames.push(f.name || 'dropped.bin');
            }
          }
        } catch {}
      } else if (f && f.size > CHAT_DIRECT_MAX_BYTES) {
        webUploadFiles.push(f);
      }
    }

    let lastRes = null;
    if (localPaths.length > 0) {
      lastRes = await runButlerUiAction({
        action: 'peer-vault-store',
        paths: localPaths,
      }, { openToastIfClosed: true, durationMs: 8000 });
    }
    if (tempLocalPaths.length > 0) {
      lastRes = await runButlerUiAction({
        action: 'peer-vault-store',
        paths: tempLocalPaths,
        displayNames: tempDisplayNames,
        moveManaged: true,
      }, { openToastIfClosed: true, durationMs: 8000 });
    }
    for (const wf of webUploadFiles) {
      lastRes = await uploadWebFileToVaultXhr(wf, chipFn);
    }

    const cleanText = (payload.files.length > 0 && payload.text === payload.files[0]?.name) ? '' : payload.text;
    const hasNonFileData = Boolean(
      payload.imageDataUrl ||
      payload.imageUrl ||
      payload.videoUrl ||
      payload.url ||
      (!payload.files.length && cleanText),
    );
    if (hasNonFileData) {
      lastRes = await runButlerUiAction({
        action: 'peer-vault-store',
        url: payload.url,
        videoUrl: payload.videoUrl,
        text: cleanText,
        title: payload.title,
        imageUrl: payload.imageUrl,
        imageDataUrl: payload.imageDataUrl,
      }, { openToastIfClosed: true, durationMs: 8000 });
    }

    if (lastRes?.chip && chipFn) chipFn(lastRes.chip, 2400);
    renderVaultUI();
    return lastRes;
  }

  let lastVaultPasteAt = 0;
  let vaultPasteInFlight = false;
  let pendingKeydownPasteTimer = null;

  function isEditableClipboardTarget(el) {
    if (!el) return false;
    const tag = String(el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
  }

  async function pasteClipboardIntoVault(dtFromDom = null, chipFn = showCoreChip) {
    const now = Date.now();
    if (vaultPasteInFlight || now - lastVaultPasteAt < 350) return null;
    lastVaultPasteAt = now;
    vaultPasteInFlight = true;
    try {
      let res = await runButlerUiAction(
        { action: 'peer-vault-paste-clipboard' },
        { openToastIfClosed: false }
      );
      if ((!res || !res.ok) && dtFromDom) {
        const extracted = extractDroppedTransfer(dtFromDom);
        if (
          extracted.files.length > 0 ||
          extracted.imageDataUrl ||
          extracted.imageUrl ||
          extracted.videoUrl ||
          extracted.url ||
          extracted.text
        ) {
          res = await storeDropToVault(dtFromDom, chipFn);
        }
      }
      if (res && res.ok) {
        vaultDrawerOpen = true;
        if (bubbleEl.classList.contains('hidden') || isVerticalBubbleMode()) {
          openBubble('usage', res.quip || '— Ting~ Đã dán dữ liệu vào Kho Dữ Liệu H.D.D.');
        } else {
          if ($('b-quip') && res.quip) $('b-quip').textContent = res.quip;
          renderBubble();
        }
        renderVaultUI();
        syncWindowLayout();
        if (chipFn) chipFn(res.chip || '📋 +DÁN KHO', 2400);
        return res;
      }
      if (chipFn) chipFn(res?.chip || 'CLIP TRỐNG', 1800);
      presentButlerResult(
        res || {
          mood: 'neutral',
          quip: 'Clipboard hiện đang trống, chưa có ảnh, tệp hay liên kết để dán vào Kho Dữ Liệu H.D.D.',
        },
        { openToastIfClosed: true, durationMs: 4200 }
      );
      return res;
    } finally {
      vaultPasteInFlight = false;
    }
  }

  bubbleEl.addEventListener('pointerdown', (e) => {
    if (phase !== 'dock' || e.target.closest('#btn-close-bubble')) return;
    armCorePasteFocus(15000);
  });

  document.addEventListener('keydown', (e) => {
    if (phase !== 'dock') return;
    const isPasteKey =
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      (e.code === 'KeyV' || String(e.key || '').toLowerCase() === 'v');
    if (!isPasteKey) return;
    if (isEditableClipboardTarget(document.activeElement)) return;
    if (!settingsModal.classList.contains('hidden')) return;
    clearTimeout(pendingKeydownPasteTimer);
    pendingKeydownPasteTimer = setTimeout(() => {
      pendingKeydownPasteTimer = null;
      pasteClipboardIntoVault(null, showCoreChip);
    }, 45);
  });

  document.addEventListener('paste', (e) => {
    if (phase !== 'dock') return;
    clearTimeout(pendingKeydownPasteTimer);
    pendingKeydownPasteTimer = null;
    if (isEditableClipboardTarget(document.activeElement)) {
      const hasFiles = Boolean(e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0);
      if (!hasFiles) return;
      e.preventDefault();
      e.stopPropagation();
      pasteClipboardIntoVault(e.clipboardData, showCoreChip);
      return;
    }
    if (!settingsModal.classList.contains('hidden')) return;
    e.preventDefault();
    e.stopPropagation();
    pasteClipboardIntoVault(e.clipboardData || null, showCoreChip);
  });

  function bindEyeDropZone(targetEl, getPersonaFn, chipFn) {
    if (!targetEl) return;
    let lastDropSide = 'right';

    ['dragenter', 'dragover'].forEach((evName) => {
      targetEl.addEventListener(evName, (e) => {
        if (phase !== 'dock') return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        lastDropSide = internalVaultDragActive ? 'right' : resolveDropHalfSide(e, targetEl, lastDropSide);
        setDropZoneVisual(true, dropHoverLabelForSide(lastDropSide), targetEl, chipFn, lastDropSide);
      });
    });

    targetEl.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && targetEl.contains(e.relatedTarget)) return;
      setDropZoneVisual(false, '', targetEl, chipFn);
    });

    targetEl.addEventListener('drop', async (e) => {
      if (phase !== 'dock') return;
      e.preventDefault();
      e.stopPropagation();
      const side = internalVaultDragActive ? 'right' : resolveDropHalfSide(e, targetEl, lastDropSide);
      setDropZoneVisual(false, '', targetEl, chipFn);

      const dt = e.dataTransfer;
      if (!dt) return;
      if (side === 'left') {
        await storeDropToVault(dt, chipFn);
        return;
      }

      const targetPersona = typeof getPersonaFn === 'function' ? getPersonaFn() : activePersona;
      const payload = extractDroppedTransfer(dt);
      const resolvedPaths = [];
      const heavyLocalPaths = [];
      const heavyWebFiles = [];

      for (const f of payload.files.slice(0, 6)) {
        const localPath = resolveLocalDropPath(f);
        if (f && f.size > CHAT_DIRECT_MAX_BYTES) {
          if (localPath) heavyLocalPaths.push(localPath);
          else heavyWebFiles.push(f);
          continue;
        }
        if (localPath) {
          resolvedPaths.push(localPath);
          continue;
        }
        if (f && f.size > 0) {
          try {
            const up = await fetch(`/api/drop-upload?name=${encodeURIComponent(f.name || 'dropped.bin')}`, {
              method: 'POST',
              body: f,
            });
            if (up.ok) {
              const resJson = await up.json();
              if (resJson && resJson.ok && resJson.path) {
                resolvedPaths.push(resJson.path);
              }
            }
          } catch {}
        }
      }

      if (heavyLocalPaths.length > 0) {
        const vaultRes = await runButlerUiAction({
          action: 'peer-vault-share',
          paths: heavyLocalPaths,
        }, { openToastIfClosed: true, durationMs: 8500 });
        if (vaultRes?.chip && chipFn) chipFn(vaultRes.chip, 2400);
      }
      for (const wf of heavyWebFiles) {
        await uploadWebFileToVaultXhr(wf, chipFn);
      }

      if (!resolvedPaths.length && !payload.imageUrl && !payload.imageDataUrl && !payload.videoUrl && !payload.url && !payload.text) return;

      const res = await runButlerUiAction({
        action: 'drop-payload',
        target: 'chat',
        persona: targetPersona,
        paths: resolvedPaths,
        url: payload.url,
        videoUrl: payload.videoUrl,
        text: payload.text,
        imageUrl: payload.imageUrl,
        imageDataUrl: payload.imageDataUrl,
        conversationId: ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '',
      }, { openToastIfClosed: true, durationMs: 8500 });
      if (res?.chip && chipFn) chipFn(res.chip, 2400);
    });

    targetEl.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault();
    });

    targetEl.addEventListener('auxclick', async (e) => {
      if (e.button !== 1 || phase !== 'dock') return;
      e.preventDefault();
      e.stopPropagation();
      const targetPersona = typeof getPersonaFn === 'function' ? getPersonaFn() : activePersona;
      const res = await runButlerUiAction({
        action: 'drop-payload',
        target: 'chat',
        fromClipboard: true,
        persona: targetPersona,
        conversationId: ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '',
      }, { openToastIfClosed: true, durationMs: 8500 });
      if (res?.chip && chipFn) chipFn(res.chip, 2400);
    });
  }

  bindEyeDropZone(coreEl, () => activePersona, showCoreChip);
  bindEyeDropZone(partnerCoreEl, () => partnerPersona, showPartnerChip);
  const clearAllEyeDropZones = () => {
    setDropZoneVisual(false, '', coreEl, showCoreChip);
    setDropZoneVisual(false, '', partnerCoreEl, showPartnerChip);
  };
  window.addEventListener('dragend', clearAllEyeDropZones);
  window.addEventListener('blur', clearAllEyeDropZones);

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
    if ($('b-chat-input')) {
      $('b-chat-input').placeholder = assistantMode === 'instant'
        ? 'Lệnh tức thì (help, đọc clipboard, pomodoro 25)...'
        : 'Nhắn hoặc gửi lệnh...';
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
      $('b-power-val').textContent = `${used} / ${budget} (${pct}%)`;
    }
    if ($('b-power-bar')) {
      const pct = Math.min(100, Math.max(0, Number(tu.budgetPct) || 0));
      $('b-power-bar').style.width = `${pct}%`;
      $('b-power-bar').dataset.level = tu.powerStatus || 'nominal';
    }

    if ($('b-hw-val')) {
      const hw = b.hardware;
      if (hw) {
        const gpuText = hw.gpu ? ` · GPU ${hw.gpu.tempC}°C` : '';
        $('b-hw-val').textContent = `CPU ${hw.cpuPct}% · RAM ${hw.ramPct}%${gpuText}`;
      } else {
        $('b-hw-val').textContent = 'Đang đo cảm biến...';
      }
    }

    const activePomo = Boolean(pomo.active && pomo.remainingSec > 0);
    if ($('b-context-row') && $('b-context-key') && $('b-context-val')) {
      $('b-context-row').classList.toggle('hidden', !activePomo);
      if (activePomo) {
        $('b-context-key').textContent = 'Pomodoro';
        $('b-context-val').textContent = `⏱ ${formatSecMMSS(pomo.remainingSec)}`;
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
    if (!$('b-quip').textContent) $('b-quip').textContent = liveState.dialogueQuip || QUIPS[0];
    syncHybridControls();
    renderButlerUI();
  }

  let doneStamp = '';
  let dialogueStamp = '';
  let lastPeerOwnersSig = '';
  function applyIncomingState(snap) {
    if (!snap || typeof snap !== 'object') return;
    const incomingPeer = snap.butler && snap.butler.peerSync ? snap.butler.peerSync : null;
    if (incomingPeer) {
      peerState = incomingPeer;
    }
    const standbyNow = isStandbyPortalOnly();
    layerEl.dataset.standby = standbyNow ? '1' : '0';
    if (standbyNow) {
      if (portalDashActive) stopPortalDashVisual();
      if (!wasStandbyPortalOnly) {
        closeBubble();
        closeRadialWheel();
      }
      if (phase !== 'dock' || !dockSettled) {
        setPhase('dock', { instant: true });
      }
    } else if (wasStandbyPortalOnly && isPersonaOwnedLocally('fairy')) {
      scheduleAutoBriefing();
    }
    wasStandbyPortalOnly = standbyNow;
    if (peerState && peerState.role === 'satellite' && peerState.connected && peerState.hostState && (!snap.source || snap.source === 'none')) {
      snap = {
        ...snap,
        mood: peerState.hostState.mood || snap.mood,
        emotionMood: peerState.hostState.emotionMood || snap.emotionMood,
        dialogueQuip: peerState.hostState.dialogueQuip || snap.dialogueQuip,
        voiceActive: Boolean(peerState.hostState.voiceActive),
      };
    }
    liveState = snap;
    const nextOwnersSig = peerState
      ? `${peerState.connected ? 1 : 0}:${peerState.localPersonas?.fairy ? 1 : 0}:${peerState.localPersonas?.youkai ? 1 : 0}:${peerState.peerEdge || 'left'}`
      : '';
    const changedOwners = nextOwnersSig !== lastPeerOwnersSig;
    lastPeerOwnersSig = nextOwnersSig;
    if (snap.butler && snap.butler.preferences) {
      butlerPrefs = { ...butlerPrefs, ...snap.butler.preferences };
      assistantMode = butlerPrefs.assistantMode === 'instant' ? 'instant' : 'antigravity';
      const nextPersona = butlerPrefs.activePersona === 'youkai' ? 'youkai' : 'fairy';
      const changedPersona = nextPersona !== activePersona;
      const nextDuo = Boolean(butlerPrefs.duoMode);
      const changedDuo = nextDuo !== duoMode;
      activePersona = nextPersona;
      duoMode = nextDuo;
      if (changedPersona) {
        writePref(KEYS.persona, activePersona);
      }
      layerEl.dataset.persona = activePersona;
      layerEl.dataset.duo = duoMode ? '1' : '0';
      mountPersonaEyeSvg(activePersona);
      syncPrefsUI();
      if ((changedDuo || changedPersona || changedOwners) && phase === 'dock') {
        syncWindowLayout();
      }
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

    if (!standbyNow && phase === 'dock' && snap.mood === 'done') {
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
    layerEl.dataset.duo = duoMode ? '1' : '0';
    coreEl.setAttribute('aria-label', activePersona === 'youkai' ? 'Youkai' : 'Fairy');
    syncDuoPartnerVisibility();
    syncPeerUI(false);

    if ($('btn-persona-toggle')) {
      $('btn-persona-toggle').dataset.persona = activePersona;
      $('btn-persona-toggle').textContent = activePersona === 'youkai' ? 'YOUKAI' : 'FAIRY';
    }
    if ($('btn-duo-toggle')) {
      $('btn-duo-toggle').dataset.on = duoMode ? '1' : '0';
    }
    if ($('sw-duo-mode')) {
      $('sw-duo-mode').dataset.on = duoMode ? '1' : '0';
    }
    if ($('duo-spotlight')) {
      $('duo-spotlight').dataset.duo = duoMode ? '1' : '0';
    }
    if ($('wheel-persona-lbl')) {
      $('wheel-persona-lbl').textContent = activePersona === 'youkai' ? 'Fairy' : 'Youkai';
    }
    if ($('set-title-name')) {
      $('set-title-name').textContent = duoMode
        ? 'Fairy + Youkai · Song AI'
        : (activePersona === 'youkai' ? 'Youkai · Corruption AI' : 'Fairy · III-Type HDD');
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
    if ($('sw-drop-autosend')) $('sw-drop-autosend').dataset.on = butlerPrefs.dropAutoSend ? '1' : '0';
    if ($('sw-speech-summary')) $('sw-speech-summary').dataset.on = butlerPrefs.speechSummaryOnly !== false ? '1' : '0';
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

  const VAULT_HEAVY_BYTES = 10 * 1024 * 1024;

  function resolveLocalDropPath(file) {
    if (!file) return '';
    try {
      const p = window.fairyDesktop?.getPathForFile?.(file);
      if (typeof p === 'string' && p.trim()) return p.trim();
    } catch {}
    return (typeof file.path === 'string' && file.path.trim()) ? file.path.trim() : '';
  }

  function formatVaultBytesUi(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function resolveVaultHttpEndpoint() {
    const ps = peerState || butlerPrefs.peerSync || {};
    const host = ps.role === 'hub'
      ? String(ps.tailscaleIp || ps.bindHost || '').trim()
      : String(ps.hubHost || '').trim();
    const port = Number(ps.port) || 17432;
    const token = String(ps.pairToken || '').trim();
    return { ps, host, port, token };
  }

  function applyVaultProgressToBox(boxEl, nameEl, pctEl, barEl, xfer) {
    if (!boxEl) return;
    if (!xfer) {
      boxEl.classList.add('hidden');
      return;
    }
    boxEl.classList.remove('hidden');
    const dirLabel = xfer.direction === 'download' ? '↓ Đang tải' : '↑ Đang gửi';
    const pct = Math.min(100, Math.max(0, Number(xfer.percent) || 0));
    if (nameEl) nameEl.textContent = `${dirLabel}: ${xfer.name || 'tệp'}`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function renderVaultProgress() {
    const xfer = localXhrTransfer || peerState?.activeTransfer || null;
    applyVaultProgressToBox($('b-vault-progress'), $('b-vault-prog-name'), $('b-vault-prog-pct'), $('b-vault-prog-bar'), xfer);
    applyVaultProgressToBox($('set-vault-progress'), $('set-vault-prog-name'), $('set-vault-prog-pct'), $('set-vault-prog-bar'), xfer);
  }

  function inferUiVaultKind(it) {
    if (it && it.kind) return it.kind;
    const ext = String(it?.ext || '').toLowerCase();
    if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.avif'].includes(ext)) return 'image';
    if (['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.wmv', '.flv'].includes(ext)) return 'video';
    return 'file';
  }

  function getVaultItemIcon(it) {
    const kind = inferUiVaultKind(it);
    if (kind === 'link') {
      if (it.mediaType === 'video') return '🎬';
      if (it.mediaType === 'image') return '🖼';
      return '🔗';
    }
    if (kind === 'text') return '📝';
    if (kind === 'image') return '🖼';
    if (kind === 'video') return '🎬';
    return '📄';
  }

  function renderVaultListContainer(containerEl, items, role) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'fz3-vault-empty';
      empty.textContent = 'Kho trống · Kéo thả hoặc bấm Fairy rồi Ctrl+V / Cmd+V để dán';
      containerEl.appendChild(empty);
      return;
    }
    for (const it of items.slice(0, 24)) {
      const kind = inferUiVaultKind(it);
      const isDataKind = kind === 'link' || kind === 'text';
      const dragReady = isDataKind ? true : Boolean(it.dragReady && it.localDragPath);
      const row = document.createElement('div');
      row.className = 'fz3-vault-item';
      row.dataset.vaultId = it.id;
      row.dataset.vaultKind = kind;
      row.dataset.dragReady = dragReady ? '1' : '0';
      row.dataset.localDragPath = it.localDragPath || '';
      row.dataset.dragUrl = it.url || '';
      row.dataset.dragText = it.content || it.name || '';
      row.dataset.dragName = it.name || '';
      row.dataset.draggable = '1';
      row.draggable = isDataKind;

      const grip = document.createElement('span');
      grip.className = 'fz3-vault-grip';
      grip.textContent = dragReady ? '⋮⋮' : '⏳';
      grip.title = isDataKind
        ? 'Giữ và kéo thẳng ra trình duyệt, khung chat hoặc Desktop'
        : (dragReady
          ? 'Giữ và kéo thẳng ra Desktop, Explorer/Finder hoặc khung chat'
          : 'Đang tải đệm hoặc bấm kéo để nạp tệp ra ngoài');

      const meta = document.createElement('div');
      meta.className = 'fz3-vault-meta';
      const nameEl = document.createElement('div');
      nameEl.className = 'fz3-vault-name';
      nameEl.textContent = `${getVaultItemIcon(it)} ${it.name || 'file.bin'}`;
      nameEl.title = (kind === 'link' ? it.url : (kind === 'text' ? it.content : it.name)) || '';
      const subEl = document.createElement('div');
      subEl.className = 'fz3-vault-sub';
      if (kind === 'link') {
        let hostLabel = it.url || '';
        try { hostLabel = new URL(it.url).hostname.replace(/^www\./i, ''); } catch {}
        const typeTag = it.mediaType === 'video' ? 'Video' : (it.mediaType === 'image' ? 'Ảnh web' : 'Liên kết');
        subEl.textContent = `${typeTag} · ${hostLabel} · từ ${it.fromDeviceName || 'Peer'}`;
      } else if (kind === 'text') {
        subEl.textContent = `Ghi chú (${formatVaultBytesUi(it.size)}) · từ ${it.fromDeviceName || 'Peer'}`;
      } else {
        subEl.textContent = `${formatVaultBytesUi(it.size)} · từ ${it.fromDeviceName || 'Peer'}`;
      }
      meta.appendChild(nameEl);
      meta.appendChild(subEl);

      const acts = document.createElement('div');
      acts.className = 'fz3-vault-acts';

      if (kind === 'link') {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'fz3-vault-act';
        openBtn.dataset.vaultOpenUrl = it.url || '';
        openBtn.textContent = '🌐 Mở';
        openBtn.title = 'Mở liên kết trong trình duyệt';
        acts.appendChild(openBtn);

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'fz3-vault-act';
        copyBtn.dataset.vaultCopy = it.id;
        copyBtn.dataset.copyText = it.url || '';
        copyBtn.textContent = '📋';
        copyBtn.title = 'Chép liên kết';
        acts.appendChild(copyBtn);
      } else if (kind === 'text') {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'fz3-vault-act';
        copyBtn.dataset.vaultCopy = it.id;
        copyBtn.dataset.copyText = it.content || it.name || '';
        copyBtn.textContent = '📋 Chép';
        copyBtn.title = 'Chép nội dung ghi chú';
        acts.appendChild(copyBtn);
      } else {
        const isDirectLocalHub = role === 'hub' && !it.isManagedCopy;
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'fz3-vault-act';
        dlBtn.dataset.vaultDl = it.id;
        dlBtn.dataset.openAfter = isDirectLocalHub ? '1' : '0';
        dlBtn.textContent = isDirectLocalHub ? '📂 Mở' : '📥 Tải';
        dlBtn.title = isDirectLocalHub ? 'Mở tệp gốc trên máy này' : 'Tải về thư mục Downloads';
        acts.appendChild(dlBtn);
      }

      if (kind === 'link' || kind === 'text' || Number(it.size || 0) <= CHAT_DIRECT_MAX_BYTES) {
        const chatBtn = document.createElement('button');
        chatBtn.type = 'button';
        chatBtn.className = 'fz3-vault-act is-chat';
        chatBtn.dataset.vaultChat = it.id;
        chatBtn.textContent = '💬';
        chatBtn.title = 'Đưa vào thanh chat Antigravity';
        acts.appendChild(chatBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'fz3-vault-act is-del';
      delBtn.dataset.vaultDel = it.id;
      delBtn.textContent = '✕';
      delBtn.title = 'Gỡ khỏi Kho Dữ Liệu (giữ nguyên tệp gốc nếu chưa sao chép)';
      acts.appendChild(delBtn);

      row.appendChild(grip);
      row.appendChild(meta);
      row.appendChild(acts);
      containerEl.appendChild(row);
    }
  }

  function renderVaultUI() {
    const ps = peerState || butlerPrefs.peerSync || {};
    const items = Array.isArray(ps.vaultItems) ? ps.vaultItems : [];
    const role = ps.role === 'satellite' ? 'satellite' : 'hub';
    const hasFeature = Boolean(items.length > 0 || (peerState && (ps.enabled !== false || ps.connected)));

    if (btnPeerVaultEl) {
      btnPeerVaultEl.classList.toggle('hidden', !hasFeature);
      btnPeerVaultEl.dataset.on = vaultDrawerOpen ? '1' : '0';
    }
    if (bVaultCountEl) {
      bVaultCountEl.classList.toggle('hidden', items.length === 0);
      bVaultCountEl.textContent = String(items.length);
    }
    if (bVaultBoxEl) {
      bVaultBoxEl.classList.toggle('hidden', !(hasFeature && vaultDrawerOpen));
    }

    renderVaultProgress();

    const sig = `${role}:${items.map((it) => `${it.id}:${it.kind || ''}:${it.size}:${it.isManagedCopy ? 1 : 0}:${it.dragReady ? 1 : 0}`).join('|')}`;
    if (sig !== lastVaultRenderSig) {
      lastVaultRenderSig = sig;
      renderVaultListContainer(bVaultListEl, items, role);
      renderVaultListContainer(setVaultListEl, items, role);
      if (!bubbleEl.classList.contains('hidden')) syncWindowLayout();
    }
  }

  function uploadWebFileToVaultXhr(file, chipFn) {
    return new Promise((resolve) => {
      const { ps, host, port, token } = resolveVaultHttpEndpoint();
      if (!host || !token) {
        presentButlerResult({
          mood: 'alert',
          quip: 'Chưa có địa chỉ Tailscale Hub hoặc Token để gửi tệp. Hãy kiểm tra tab Đa thiết bị hoặc bấm + Chọn tệp.',
        }, { openToastIfClosed: true, durationMs: 6500 });
        resolve({ ok: false, error: 'missing_endpoint' });
        return;
      }
      const q = new URLSearchParams({
        name: file.name || 'dropped.bin',
        fromId: ps.deviceId || 'local',
        from: ps.deviceName || 'WebView',
        size: String(file.size || 0),
      });
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `http://${host}:${port}/api/peer/vault/upload?${q.toString()}`, true);
      xhr.setRequestHeader('X-HDD-Token', token);
      xhr.setRequestHeader('X-HDD-Size', String(file.size || 0));

      localXhrTransfer = {
        id: 'xhr-up',
        name: file.name || 'dropped.bin',
        direction: 'upload',
        bytesDone: 0,
        bytesTotal: Number(file.size) || 0,
        percent: 0,
      };
      renderVaultProgress();

      xhr.upload.onprogress = (ev) => {
        const total = ev.lengthComputable ? ev.total : (Number(file.size) || ev.loaded || 0);
        const pct = total > 0 ? Math.min(100, Math.round((ev.loaded / total) * 100)) : 0;
        localXhrTransfer = {
          id: 'xhr-up',
          name: file.name || 'dropped.bin',
          direction: 'upload',
          bytesDone: ev.loaded,
          bytesTotal: total,
          percent: pct,
        };
        renderVaultProgress();
      };

      const finish = (resObj) => {
        localXhrTransfer = null;
        renderVaultProgress();
        resolve(resObj);
      };

      xhr.onload = async () => {
        let parsed = null;
        try { parsed = JSON.parse(xhr.responseText || '{}'); } catch {}
        if (xhr.status >= 200 && xhr.status < 300 && parsed?.ok) {
          await runButlerUiAction({ action: 'peer-vault-refresh' });
          presentButlerResult({
            mood: 'smug',
            quip: `— Ting~ Đã đẩy ${file.name || 'tệp'} (${formatVaultBytesUi(file.size)}) vào Kho Tệp H.D.D.`,
            chip: '📦 +KHO TỆP',
          }, { openToastIfClosed: true, durationMs: 7000 });
          if (chipFn) chipFn('📦 +KHO TỆP', 2400);
          finish({ ok: true, item: parsed.item });
        } else {
          presentButlerResult({
            mood: 'alert',
            quip: `Gửi tệp vào Kho Tệp thất bại (HTTP ${xhr.status}).`,
          }, { openToastIfClosed: true, durationMs: 6500 });
          finish({ ok: false, error: `http_${xhr.status}` });
        }
      };

      xhr.onerror = () => {
        presentButlerResult({
          mood: 'alert',
          quip: 'Không kết nối được tới Tailscale File Vault. Hãy kiểm tra Tailscale hoặc tường lửa.',
        }, { openToastIfClosed: true, durationMs: 6500 });
        finish({ ok: false, error: 'xhr_error' });
      };

      xhr.send(file);
    });
  }

  function syncPeerUI(forceInputs = false) {
    const ps = peerState || butlerPrefs.peerSync || {};
    if (btnPeerJumpEl) {
      btnPeerJumpEl.classList.toggle('hidden', !peerState?.connected);
    }
    renderVaultUI();
    if (!draftPeerCfg || forceInputs) {
      draftPeerCfg = {
        enabled: ps.enabled !== false,
        role: ps.role === 'satellite' ? 'satellite' : 'hub',
        peerEdge: ps.peerEdge === 'right' ? 'right' : 'left',
        hubHost: String(ps.hubHost || '100.103.45.69'),
        pairToken: String(ps.pairToken || ''),
        remoteTts: ps.remoteTts !== false,
        remoteDrop: ps.remoteDrop !== false,
        autoUpdate: ps.autoUpdate !== false,
      };
    }
    const statusEl = $('peer-status-badge');
    if (statusEl) {
      const conn = Boolean(peerState?.connected);
      statusEl.dataset.connected = conn ? '1' : '0';
      if (conn) {
        const msTxt = peerState?.latencyMs ? ` (${peerState.latencyMs}ms)` : '';
        statusEl.textContent = `● Đã kết nối: ${peerState.peerName || peerState.peerIp || 'Máy kia'}${msTxt}`;
      } else if (peerState?.bindError) {
        statusEl.textContent = `● ${peerState.bindError}`;
      } else if (draftPeerCfg.role === 'hub') {
        statusEl.textContent = `● Hub sẵn sàng · Chờ MacBook (${peerState?.tailscaleIp || 'Tailscale'}:${peerState?.port || 17432})`;
      } else {
        statusEl.textContent = `● Đang kết nối tới ${draftPeerCfg.hubHost}:${peerState?.port || 17432}...`;
      }
    }
    if ($('peer-self-ip')) {
      const ipTxt = peerState?.tailscaleIp || 'chưa thấy IP Tailscale';
      $('peer-self-ip').textContent = `Máy này (${peerState?.deviceName || 'Node'}): ${ipTxt}`;
    }
    if ($('sw-peer-enabled')) $('sw-peer-enabled').dataset.on = draftPeerCfg.enabled ? '1' : '0';
    if ($('sw-peer-remotetts')) $('sw-peer-remotetts').dataset.on = draftPeerCfg.remoteTts ? '1' : '0';
    if ($('sw-peer-remotedrop')) $('sw-peer-remotedrop').dataset.on = draftPeerCfg.remoteDrop ? '1' : '0';
    if ($('sw-peer-autoupdate')) $('sw-peer-autoupdate').dataset.on = draftPeerCfg.autoUpdate !== false ? '1' : '0';
    if ($('peer-code-sync-status')) {
      const cs = peerState?.codeSync;
      if (!cs) {
        $('peer-code-sync-status').textContent = 'Mã nguồn: đang chờ trạng thái từ engine...';
      } else {
        const localTxt = cs.localRevision ? `${cs.localRevision} (${cs.fileCount || 0} tệp)` : 'chưa quét';
        const peerTxt = peerState?.connected
          ? (cs.peerRevision ? `${cs.peerRevision}${cs.inSync ? ' · Khớp 100%' : ' · Khác phiên bản'}` : 'đang bắt tay')
          : 'máy kia offline';
        let detail = `Máy này: ${localTxt} · Máy kia: ${peerTxt}`;
        if (cs.lastError) {
          detail += ` · Lỗi: ${cs.lastError}`;
        } else if (cs.lastSyncAt && Array.isArray(cs.lastFiles) && cs.lastFiles.length > 0) {
          const arrow = cs.lastDirection === 'in' ? '↓ Nhận' : (cs.lastDirection === 'out' ? '↑ Đẩy' : '⏳ Chờ');
          const first = String(cs.lastFiles[0]).split('/').pop();
          const more = cs.lastFiles.length > 1 ? ` +${cs.lastFiles.length - 1}` : '';
          detail += ` · ${arrow}: ${first}${more}`;
        }
        if (cs.needsNativeRebuild) {
          detail += ' · ⚠ Có tệp Rust (src-tauri/src) cần cargo build';
        }
        $('peer-code-sync-status').textContent = detail;
      }
    }
    document.querySelectorAll('[data-peer-role]').forEach((b) => {
      b.dataset.on = b.dataset.peerRole === draftPeerCfg.role ? '1' : '0';
    });
    document.querySelectorAll('[data-peer-edge]').forEach((b) => {
      b.dataset.on = b.dataset.peerEdge === draftPeerCfg.peerEdge ? '1' : '0';
    });
    const peerPane = $('set-pane-peer');
    const editingPeer = Boolean(peerPane && document.activeElement && peerPane.contains(document.activeElement));
    if (forceInputs || (!editingPeer && settingsModal.classList.contains('hidden'))) {
      if ($('inp-peer-host')) $('inp-peer-host').value = draftPeerCfg.hubHost;
      if ($('inp-peer-token')) $('inp-peer-token').value = draftPeerCfg.pairToken;
    } else if (!editingPeer) {
      if ($('inp-peer-host') && !$('inp-peer-host').value && draftPeerCfg.hubHost) {
        $('inp-peer-host').value = draftPeerCfg.hubHost;
      }
      if ($('inp-peer-token') && !$('inp-peer-token').value && draftPeerCfg.pairToken) {
        $('inp-peer-token').value = draftPeerCfg.pairToken;
      }
    }
    const listEl = $('peer-discovered-list');
    if (listEl) {
      const list = Array.isArray(peerState?.discoveredPeers) ? peerState.discoveredPeers : [];
      listEl.innerHTML = '';
      listEl.classList.toggle('hidden', list.length === 0);
      for (const p of list.slice(0, 6)) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'fz3-peer-pill';
        pill.dataset.online = p.online ? '1' : '0';
        pill.textContent = `${p.hostName} (${p.ip})`;
        pill.title = `${p.os || 'device'} · ${p.online ? 'Trực tuyến' : 'Ngoại tuyến'}`;
        pill.addEventListener('click', () => {
          draftPeerCfg.hubHost = p.ip;
          if ($('inp-peer-host')) $('inp-peer-host').value = p.ip;
        });
        listEl.appendChild(pill);
      }
    }
  }

  function setSettingsTab(tab = 'main') {
    const activeTab = (tab === 'advanced' || tab === 'peer') ? tab : 'main';
    document.querySelectorAll('[data-set-tab]').forEach((b) => {
      b.dataset.on = b.dataset.setTab === activeTab ? '1' : '0';
    });
    if ($('set-pane-main')) $('set-pane-main').classList.toggle('hidden', activeTab !== 'main');
    if ($('set-pane-advanced')) $('set-pane-advanced').classList.toggle('hidden', activeTab !== 'advanced');
    if ($('set-pane-peer')) $('set-pane-peer').classList.toggle('hidden', activeTab !== 'peer');
    if (activeTab === 'peer') syncPeerUI(true);
  }

  function openSettings() {
    closeBubble();
    setSettingsTab('main');
    syncPeerUI(true);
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
      const sp = (res.persona === 'fairy' || res.persona === 'youkai') ? res.persona : (bubbleEl.dataset.speaker || activePersona);
      if (bubbleEl.classList.contains('hidden')) {
        $('b-quip').textContent = res.quip;
        if (openToastIfClosed) openBubble('toast', res.quip, durationMs, { speaker: sp });
      } else {
        const cleanedQuip = isVerticalBubbleMode() ? String(res.quip).replace(/^[—–-]\s*/, '') : String(res.quip);
        $('b-quip').textContent = cleanedQuip;
        bubbleEl.dataset.speaker = sp;
        if (isVerticalBubbleMode() && $('bubble-head')) {
          $('bubble-head').textContent = sp === 'youkai' ? 'YOUKAI' : 'FAIRY';
        }
        syncWindowLayout();
        requestAnimationFrame(() => {
          if (!bubbleEl.classList.contains('hidden')) syncWindowLayout();
        });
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
    closeBubble({ disarmPasteFocus: true });
  });
  if ($('btn-expand-bubble')) {
    $('btn-expand-bubble').addEventListener('click', () => {
      delete bubbleEl.dataset.richLock;
      const cur = bubbleEl.dataset.mode;
      const next = cur === 'toast' ? 'hybrid' : cur === 'hybrid' ? 'usage' : 'hybrid';
      openBubble(next);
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
          : '— Đã chuyển lệnh qua Plugin Bridge. Nếu khung Fairy HDD chưa tải bản mới, ngài đóng/mở lại 1 lần.';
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
  if ($('btn-b-duo')) {
    $('btn-b-duo').addEventListener('click', async () => {
      if (!duoMode) {
        await runButlerUiAction({ action: 'set-duo-mode', enabled: true, speak: false }, { openToastIfClosed: false });
      }
      await runButlerUiAction({ action: 'duo-banter', speak: true }, { openToastIfClosed: true, durationMs: 12000 });
    });
  }
  if ($('btn-b-settings')) $('btn-b-settings').addEventListener('click', openSettings);
  $('btn-close-settings').addEventListener('click', closeSettings);
  document.querySelectorAll('[data-set-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setSettingsTab(btn.dataset.setTab));
  });
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettings();
  });

  if ($('btn-persona-toggle')) {
    $('btn-persona-toggle').addEventListener('click', () => {
      runButlerUiAction({ action: 'set-persona', persona: 'toggle' }, { openToastIfClosed: true, durationMs: 7500 });
    });
  }
  if ($('btn-duo-toggle')) {
    $('btn-duo-toggle').addEventListener('click', () => {
      runButlerUiAction({ action: 'set-duo-mode', enabled: 'toggle' }, { openToastIfClosed: true, durationMs: 9000 });
    });
  }
  if ($('sw-duo-mode')) {
    $('sw-duo-mode').addEventListener('click', () => {
      runButlerUiAction({ action: 'set-duo-mode', enabled: 'toggle' }, { openToastIfClosed: false });
    });
  }
  if ($('btn-s-duo-banter')) {
    $('btn-s-duo-banter').addEventListener('click', async () => {
      closeSettings();
      if (phase !== 'dock') setPhase('dock');
      if (!duoMode) {
        await runButlerUiAction({ action: 'set-duo-mode', enabled: true, speak: false }, { openToastIfClosed: false });
      }
      await runButlerUiAction({ action: 'duo-banter', speak: true }, { openToastIfClosed: true, durationMs: 12000 });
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
  if ($('sw-drop-autosend')) {
    $('sw-drop-autosend').addEventListener('click', async () => {
      const next = !butlerPrefs.dropAutoSend;
      butlerPrefs.dropAutoSend = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ dropAutoSend: next }).catch(() => {});
      }
    });
  }
  if ($('sw-speech-summary')) {
    $('sw-speech-summary').addEventListener('click', async () => {
      const next = butlerPrefs.speechSummaryOnly === false;
      butlerPrefs.speechSummaryOnly = next;
      syncPrefsUI();
      if (window.fairyDesktop && window.fairyDesktop.setButlerPrefs) {
        await window.fairyDesktop.setButlerPrefs({ speechSummaryOnly: next }).catch(() => {});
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

  if (btnPeerJumpEl) {
    btnPeerJumpEl.addEventListener('click', () => {
      const soloPartnerOnly = !isPersonaOwnedLocally(activePersona) && isPersonaOwnedLocally(partnerPersona);
      const targetPersona = duoMode ? (soloPartnerOnly ? partnerPersona : activePersona) : 'both';
      const yRatio = Math.min(0.88, Math.max(0.12, (dockScreenPos?.y - displayBounds.y) / Math.max(1, displayBounds.height)));
      runButlerUiAction({
        action: 'peer-jump',
        persona: targetPersona,
        fromEdge: peerState?.peerEdge || 'left',
        yRatio,
      }, { openToastIfClosed: true, durationMs: 4200 });
    });
  }
  async function triggerQuickSummon() {
    startPortalSummonPulse(550);
    const res = await runButlerUiAction(
      { action: 'peer-recall', persona: 'both', yRatio: 0.5 },
      { openToastIfClosed: false },
    );
    if (!res || !res.ok || res.alreadyLocal || (!res.inTransit && !res.queued)) {
      clearPortalSummonPulse();
      if (res && (res.quip || res.chip || !res.ok)) {
        presentButlerResult(res, { openToastIfClosed: Boolean(res?.quip), durationMs: 4200 });
      }
    }
    return res;
  }

  if (portalDockEl) {
    portalDockEl.addEventListener('click', () => {
      triggerQuickSummon();
    });
    portalDockEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSettings();
    });
  }
  if ($('sw-peer-enabled')) {
    $('sw-peer-enabled').addEventListener('click', () => {
      syncPeerUI(false);
      draftPeerCfg.enabled = !draftPeerCfg.enabled;
      $('sw-peer-enabled').dataset.on = draftPeerCfg.enabled ? '1' : '0';
    });
  }
  if ($('sw-peer-remotetts')) {
    $('sw-peer-remotetts').addEventListener('click', () => {
      syncPeerUI(false);
      draftPeerCfg.remoteTts = !draftPeerCfg.remoteTts;
      $('sw-peer-remotetts').dataset.on = draftPeerCfg.remoteTts ? '1' : '0';
    });
  }
  if ($('sw-peer-remotedrop')) {
    $('sw-peer-remotedrop').addEventListener('click', () => {
      syncPeerUI(false);
      draftPeerCfg.remoteDrop = !draftPeerCfg.remoteDrop;
      $('sw-peer-remotedrop').dataset.on = draftPeerCfg.remoteDrop ? '1' : '0';
    });
  }
  if ($('sw-peer-autoupdate')) {
    $('sw-peer-autoupdate').addEventListener('click', async () => {
      syncPeerUI(false);
      draftPeerCfg.autoUpdate = draftPeerCfg.autoUpdate === false;
      $('sw-peer-autoupdate').dataset.on = draftPeerCfg.autoUpdate ? '1' : '0';
      await runButlerUiAction(
        { action: 'peer-update-config', peerSync: { autoUpdate: draftPeerCfg.autoUpdate } },
        { openToastIfClosed: false },
      );
      syncPeerUI(false);
    });
  }
  document.querySelectorAll('[data-peer-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncPeerUI(false);
      draftPeerCfg.role = btn.dataset.peerRole === 'satellite' ? 'satellite' : 'hub';
      draftPeerCfg.peerEdge = draftPeerCfg.role === 'satellite' ? 'right' : 'left';
      document.querySelectorAll('[data-peer-role]').forEach((b) => { b.dataset.on = b.dataset.peerRole === draftPeerCfg.role ? '1' : '0'; });
      document.querySelectorAll('[data-peer-edge]').forEach((b) => { b.dataset.on = b.dataset.peerEdge === draftPeerCfg.peerEdge ? '1' : '0'; });
    });
  });
  document.querySelectorAll('[data-peer-edge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncPeerUI(false);
      draftPeerCfg.peerEdge = btn.dataset.peerEdge === 'right' ? 'right' : 'left';
      document.querySelectorAll('[data-peer-edge]').forEach((b) => { b.dataset.on = b.dataset.peerEdge === draftPeerCfg.peerEdge ? '1' : '0'; });
    });
  });
  if ($('btn-peer-discover')) {
    $('btn-peer-discover').addEventListener('click', async () => {
      await runButlerUiAction({ action: 'peer-discover' }, { openToastIfClosed: false });
      syncPeerUI(false);
    });
  }
  if ($('btn-peer-copy-token')) {
    $('btn-peer-copy-token').addEventListener('click', () => {
      const val = ($('inp-peer-token') && $('inp-peer-token').value.trim()) || peerState?.pairToken || '';
      if (val && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).catch(() => {});
      }
      if ($('peer-status-badge')) $('peer-status-badge').textContent = `● Đã chép mã: ${val}`;
    });
  }
  if ($('btn-peer-regen-token')) {
    $('btn-peer-regen-token').addEventListener('click', async () => {
      const res = await runButlerUiAction({ action: 'peer-regen-token' }, { openToastIfClosed: false });
      if (res?.pairToken) {
        draftPeerCfg = { ...(draftPeerCfg || {}), pairToken: res.pairToken };
        if ($('inp-peer-token')) $('inp-peer-token').value = res.pairToken;
      }
      syncPeerUI(false);
    });
  }
  if ($('btn-peer-save')) {
    $('btn-peer-save').addEventListener('click', async () => {
      syncPeerUI(false);
      const patch = {
        ...draftPeerCfg,
        hubHost: ($('inp-peer-host') && $('inp-peer-host').value.trim()) || draftPeerCfg.hubHost || '100.103.45.69',
        pairToken: (($('inp-peer-token') && $('inp-peer-token').value.trim()) || draftPeerCfg.pairToken || '').toUpperCase(),
      };
      draftPeerCfg = { ...patch };
      await runButlerUiAction({ action: 'peer-update-config', peerSync: patch }, { openToastIfClosed: false });
      syncPeerUI(true);
    });
  }
  if ($('btn-peer-ping')) {
    $('btn-peer-ping').addEventListener('click', async () => {
      await runButlerUiAction({ action: 'peer-ping' }, { openToastIfClosed: false });
      syncPeerUI(false);
    });
  }
  if ($('btn-peer-jump-now')) {
    $('btn-peer-jump-now').addEventListener('click', () => {
      closeSettings();
      runButlerUiAction({ action: 'peer-jump', persona: 'both', fromEdge: peerState?.peerEdge || 'left', yRatio: 0.5 }, { openToastIfClosed: true, durationMs: 4200 });
    });
  }
  if ($('btn-peer-split-duo')) {
    $('btn-peer-split-duo').addEventListener('click', () => {
      closeSettings();
      runButlerUiAction({ action: 'peer-split-duo' }, { openToastIfClosed: true, durationMs: 5500 });
    });
  }
  if ($('btn-peer-recall-now')) {
    $('btn-peer-recall-now').addEventListener('click', () => {
      closeSettings();
      runButlerUiAction({ action: 'peer-recall', persona: 'both' }, { openToastIfClosed: true, durationMs: 4200 });
    });
  }
  if ($('btn-peer-code-sync')) {
    $('btn-peer-code-sync').addEventListener('click', async () => {
      await runButlerUiAction({ action: 'peer-code-sync', mode: 'auto' }, { openToastIfClosed: true, durationMs: 6500 });
      syncPeerUI(false);
    });
  }
  if ($('btn-peer-code-push')) {
    $('btn-peer-code-push').addEventListener('click', async () => {
      await runButlerUiAction({ action: 'peer-code-sync', mode: 'push' }, { openToastIfClosed: true, durationMs: 6500 });
      syncPeerUI(false);
    });
  }
  if (btnPeerVaultEl) {
    btnPeerVaultEl.addEventListener('click', () => {
      vaultDrawerOpen = !vaultDrawerOpen;
      renderVaultUI();
      if (!bubbleEl.classList.contains('hidden')) syncWindowLayout();
      if (vaultDrawerOpen) runButlerUiAction({ action: 'peer-vault-refresh' });
    });
  }
  const triggerVaultPick = async () => {
    const res = await runButlerUiAction({ action: 'peer-vault-pick' }, { openToastIfClosed: true, durationMs: 7500 });
    if (res?.chip) showCoreChip(res.chip, 2400);
  };
  if ($('btn-vault-pick')) $('btn-vault-pick').addEventListener('click', triggerVaultPick);
  if ($('btn-vault-paste')) {
    $('btn-vault-paste').addEventListener('click', () => {
      pasteClipboardIntoVault(null, showCoreChip);
    });
  }
  if ($('btn-peer-vault-pick')) $('btn-peer-vault-pick').addEventListener('click', triggerVaultPick);
  if ($('btn-vault-open-dl')) {
    $('btn-vault-open-dl').addEventListener('click', () => {
      runButlerUiAction({ action: 'peer-vault-open-downloads' }, { openToastIfClosed: true, durationMs: 4500 });
    });
  }
  if ($('btn-peer-vault-dl-dir')) {
    $('btn-peer-vault-dl-dir').addEventListener('click', () => {
      runButlerUiAction({ action: 'peer-vault-open-downloads' }, { openToastIfClosed: true, durationMs: 4500 });
    });
  }
  if ($('btn-peer-vault-refresh')) {
    $('btn-peer-vault-refresh').addEventListener('click', () => {
      runButlerUiAction({ action: 'peer-vault-refresh' });
    });
  }

  function bindVaultListClicks(el) {
    if (!el) return;
    el.addEventListener('click', async (e) => {
      const openUrlBtn = e.target.closest('[data-vault-open-url]');
      if (openUrlBtn) {
        const res = await runButlerUiAction({
          action: 'peer-vault-open-url',
          url: openUrlBtn.dataset.vaultOpenUrl,
        }, { openToastIfClosed: true, durationMs: 5000 });
        if (res?.chip) showCoreChip(res.chip, 2000);
        return;
      }
      const copyBtn = e.target.closest('[data-vault-copy]');
      if (copyBtn) {
        const txt = copyBtn.dataset.copyText || '';
        if (txt && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).catch(() => {});
        }
        showCoreChip('📋 ĐÃ CHÉP', 1800);
        return;
      }
      const chatBtn = e.target.closest('[data-vault-chat]');
      if (chatBtn) {
        const res = await runButlerUiAction({
          action: 'peer-vault-to-chat',
          id: chatBtn.dataset.vaultChat,
          persona: activePersona,
          conversationId: ($('b-conv-select') && $('b-conv-select').value) || liveState.conversationId || '',
        }, { openToastIfClosed: true, durationMs: 7500 });
        if (res?.chip) showCoreChip(res.chip, 2400);
        return;
      }
      const dlBtn = e.target.closest('[data-vault-dl]');
      if (dlBtn) {
        const res = await runButlerUiAction({
          action: 'peer-vault-download',
          id: dlBtn.dataset.vaultDl,
          openAfter: dlBtn.dataset.openAfter === '1',
        }, { openToastIfClosed: true, durationMs: 7500 });
        if (res?.chip) showCoreChip(res.chip, 2400);
        return;
      }
      const delBtn = e.target.closest('[data-vault-del]');
      if (delBtn) {
        await runButlerUiAction({ action: 'peer-vault-remove', id: delBtn.dataset.vaultDel }, { openToastIfClosed: true, durationMs: 4500 });
      }
    });
  }
  bindVaultListClicks(bVaultListEl);
  bindVaultListClicks(setVaultListEl);

  const vaultPrefetchCooldown = new Map();
  let passthroughTimer = null;

  function endInternalVaultDragVisuals() {
    internalVaultDragActive = false;
    clearTimeout(passthroughTimer);
    passthroughTimer = null;
    document.querySelectorAll('.fz3-vault-item.is-dragging-out').forEach((el) => el.classList.remove('is-dragging-out'));
    if (activeHtml5DragFromSettings || activeNativeDragFromSettings) {
      activeHtml5DragFromSettings = false;
      activeNativeDragFromSettings = false;
      if (settingsModal) settingsModal.classList.remove('is-dragging-passthrough');
      if (!settingsModal.classList.contains('hidden')) {
        setIgnoreMouse(false);
        syncWindowLayout();
      }
    }
  }

  function escapeCssHtmlAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function bindVaultListDragOut(el, { fromSettings = false } = {}) {
    if (!el) return;

    el.addEventListener('pointerover', (e) => {
      const row = e.target.closest('.fz3-vault-item');
      if (!row || row.dataset.dragReady === '1') return;
      const vid = row.dataset.vaultId || '';
      const kind = row.dataset.vaultKind || 'file';
      if (!vid || kind === 'link' || kind === 'text') return;
      const now = Date.now();
      if (now - (vaultPrefetchCooldown.get(vid) || 0) < 8000) return;
      vaultPrefetchCooldown.set(vid, now);
      runButlerUiAction({ action: 'peer-vault-prepare-drag', id: vid }, { openToastIfClosed: false });
    });

    el.addEventListener('dragstart', (e) => {
      if (e.target.closest('.fz3-vault-acts, button')) {
        e.preventDefault();
        return;
      }
      const row = e.target.closest('.fz3-vault-item');
      if (!row) return;
      const kind = row.dataset.vaultKind || 'file';
      if (kind !== 'link' && kind !== 'text') {
        e.preventDefault();
        return;
      }
      const dt = e.dataTransfer;
      if (!dt) return;
      dt.effectAllowed = 'copy';
      if (kind === 'link') {
        const dragUrl = row.dataset.dragUrl || '';
        const dragTitle = row.dataset.dragName || dragUrl;
        if (!dragUrl) {
          e.preventDefault();
          return;
        }
        dt.setData('text/uri-list', dragUrl);
        dt.setData('text/plain', dragUrl);
        dt.setData('text/html', `<a href="${escapeCssHtmlAttr(dragUrl)}">${escapeCssHtmlAttr(dragTitle)}</a>`);
      } else {
        const dragText = row.dataset.dragText || '';
        if (!dragText) {
          e.preventDefault();
          return;
        }
        dt.setData('text/plain', dragText);
      }
      internalVaultDragActive = true;
      row.classList.add('is-dragging-out');
      showCoreChip(kind === 'link' ? '🔗 KÉO LINK RA NGOÀI' : '📝 KÉO CHỮ RA NGOÀI', 2200);
      if (fromSettings && settingsModal) {
        activeHtml5DragFromSettings = true;
        clearTimeout(passthroughTimer);
        passthroughTimer = setTimeout(() => {
          if (internalVaultDragActive && activeHtml5DragFromSettings) {
            settingsModal.classList.add('is-dragging-passthrough');
            setIgnoreMouse(true);
          }
        }, 70);
      }
    });

    el.addEventListener('dragend', () => {
      endInternalVaultDragVisuals();
    });

    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || phase !== 'dock') return;
      if (e.target.closest('.fz3-vault-acts, button')) return;
      const row = e.target.closest('.fz3-vault-item');
      if (!row) return;
      const kind = row.dataset.vaultKind || 'file';
      if (kind === 'link' || kind === 'text') return;

      const vid = row.dataset.vaultId || '';
      const startX = e.clientX;
      const startY = e.clientY;
      let triggered = false;

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
      };

      const onUp = () => cleanup();

      const onMove = (ev) => {
        if (triggered) return;
        if ((ev.buttons & 1) === 0) {
          cleanup();
          return;
        }
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        triggered = true;
        cleanup();

        const curRow = Array.from(el.querySelectorAll('.fz3-vault-item')).find((n) => n.dataset.vaultId === vid) || row;
        const localPath = curRow.dataset.localDragPath || '';
        if (localPath && window.fairyDesktop && typeof window.fairyDesktop.startNativeDrag === 'function') {
          internalVaultDragActive = true;
          curRow.classList.add('is-dragging-out');
          showCoreChip('🖐 KÉO THẢ RA NGOÀI', 2500);
          if (fromSettings && settingsModal) {
            activeNativeDragFromSettings = true;
            settingsModal.classList.add('is-dragging-passthrough');
          }
          Promise.resolve(window.fairyDesktop.startNativeDrag([localPath]))
            .then((res) => {
              if (!res || !res.ok) {
                endInternalVaultDragVisuals();
                showCoreChip('⚠ KHÔNG KÉO ĐƯỢC', 2000);
              }
            })
            .catch(() => endInternalVaultDragVisuals());
          return;
        }

        showCoreChip('⏳ ĐANG TẢI ĐỆM ĐỂ KÉO...', 4000);
        runButlerUiAction({ action: 'peer-vault-prepare-drag', id: vid }, { openToastIfClosed: false })
          .then((res) => {
            if (res?.ok && res.filePath) {
              showCoreChip('✅ SẴN SÀNG · KÉO LẠI NGAY!', 3000);
            } else {
              showCoreChip('⚠ CHƯA TẢI ĐỆM ĐƯỢC', 2400);
            }
          })
          .catch(() => {});
      };

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });
  }

  bindVaultListDragOut(bVaultListEl, { fromSettings: false });
  bindVaultListDragOut(setVaultListEl, { fromSettings: true });

  if (bVaultBoxEl) {
    ['dragenter', 'dragover'].forEach((evName) => {
      bVaultBoxEl.addEventListener(evName, (e) => {
        if (internalVaultDragActive) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        bVaultBoxEl.dataset.dropHover = '1';
      });
    });
    bVaultBoxEl.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && bVaultBoxEl.contains(e.relatedTarget)) return;
      delete bVaultBoxEl.dataset.dropHover;
    });
    bVaultBoxEl.addEventListener('drop', async (e) => {
      delete bVaultBoxEl.dataset.dropHover;
      if (internalVaultDragActive) return;
      e.preventDefault();
      e.stopPropagation();
      await storeDropToVault(e.dataTransfer, showCoreChip);
    });
  }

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
    if (window.fairyDesktop.onNativeDragEnd) {
      window.fairyDesktop.onNativeDragEnd((ev) => {
        endInternalVaultDragVisuals();
        if (ev && ev.result === 'dropped') {
          showCoreChip('✅ ĐÃ THẢ RA NGOÀI', 2200);
        }
      });
    }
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
        const standbyEvt = isStandbyPortalOnly();
        if (evt.kind === 'peer-vault-new' || evt.kind === 'peer-vault-downloaded') {
          renderVaultUI();
        }
        if (evt.kind === 'peer-code-synced' || evt.kind === 'peer-code-ack') {
          syncPeerUI(false);
        }
        if (
          standbyEvt &&
          evt.kind !== 'peer-portal-arrive' &&
          evt.kind !== 'peer-portal-depart' &&
          evt.kind !== 'peer-summon-pending' &&
          evt.kind !== 'peer-vault-new' &&
          evt.kind !== 'peer-vault-downloaded'
        ) {
          return;
        }
        if (evt.kind === 'peer-summon-pending') {
          startPortalSummonPulse(evt.dashDurationMs);
          return;
        }
        if (evt.kind === 'peer-portal-depart') {
          if (Number(evt.dashDurationMs) > 0 && !standbyEvt) {
            runPortalDepartDash(evt);
          }
          return;
        }
        if (evt.kind === 'peer-portal-arrive') {
          clearPortalSummonPulse();
          stopPortalDashVisual();
          if (portalArriveRaf) cancelAnimationFrame(portalArriveRaf);
          portalArriveRaf = 0;
          clearTimeout(portalArriveTimer);
          if (phase !== 'dock' || !dockSettled) setPhase('dock', { instant: true });
          const edge = evt.entryEdge === 'right' ? 'right' : 'left';
          const yRatio = Math.min(0.88, Math.max(0.12, Number(evt.yRatio) || 0.5));
          const targetY = displayBounds.y + Math.round(displayBounds.height * yRatio);
          const half = DOCK_SIZE / 2 + 12;
          const startEdgeX = edge === 'right' ? (displayBounds.x + displayBounds.width - 14) : (displayBounds.x + 14);
          const insetX = edge === 'right' ? (displayBounds.x + displayBounds.width - half - 44) : (displayBounds.x + half + 44);
          portalArriveActive = true;
          const soloPartnerArrive = evt.persona === partnerPersona && !isPersonaOwnedLocally(activePersona);
          const startLocalX = startEdgeX - displayBounds.x;
          const startLocalY = targetY - displayBounds.y;
          portalDashLocalPos = {
            x: startLocalX,
            y: startLocalY,
            partnerX: soloPartnerArrive ? startLocalX : (startLocalX + partnerSide * DUO_GAP),
          };
          dockScreenPos = clampPos(insetX, targetY);
          if (portalRiftEl) {
            portalRiftEl.dataset.edge = edge;
            portalRiftEl.style.top = `${Math.round(targetY - displayBounds.y)}px`;
            portalRiftEl.classList.remove('hidden');
          }
          if (portalFillEl) portalFillEl.style.height = '100%';
          if ($('peer-portal-label')) $('peer-portal-label').textContent = 'CỔNG HOLLOW';
          syncWindowLayout();
          playPortalJumpSfx();
          const animEl = soloPartnerArrive ? partnerCoreEl : coreEl;
          if (animEl) {
            animEl.classList.remove('is-portal-depart', 'is-portal-dash', 'is-portal-arrive');
            delete animEl.dataset.dashDir;
            void animEl.offsetWidth;
            animEl.classList.add('is-portal-arrive');
            setTimeout(() => animEl.classList.remove('is-portal-arrive'), 360);
          }
          const t0 = performance.now();
          const finishArrive = () => {
            portalArriveRaf = 0;
            portalArriveActive = false;
            portalDashLocalPos = null;
            clearTimeout(portalArriveTimer);
            portalArriveTimer = null;
            if (portalRiftEl) {
              portalRiftEl.classList.add('hidden');
              portalRiftEl.style.top = '';
            }
            if (portalFillEl) portalFillEl.style.height = '0%';
            dockScreenPos = clampPos(insetX, targetY);
            customPos = { x: dockScreenPos.x, y: dockScreenPos.y };
            writePref(KEYS.pos, customPos);
            syncWindowLayout();
          };
          const slideStep = (nowTs) => {
            const p = Math.min(1, (nowTs - t0) / 300);
            const ease = 1 - Math.pow(1 - p, 3);
            const curX = startEdgeX + (insetX - startEdgeX) * ease;
            const curLocalX = curX - displayBounds.x;
            const curLocalY = targetY - displayBounds.y;
            const partnerLocalX = soloPartnerArrive ? curLocalX : (curLocalX + partnerSide * DUO_GAP);
            portalDashLocalPos = { x: curLocalX, y: curLocalY, partnerX: partnerLocalX };
            setCoreCssPos(curLocalX, curLocalY, partnerLocalX, curLocalY);
            if (p < 1) {
              portalArriveRaf = requestAnimationFrame(slideStep);
            } else {
              finishArrive();
            }
          };
          portalArriveTimer = setTimeout(finishArrive, 480);
          portalArriveRaf = requestAnimationFrame(slideStep);
        }
        presentButlerResult(evt, { openToastIfClosed: true, durationMs: 9000 });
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
        openBubble('hybrid', '— Trợ lý Tức thì HDD sẵn sàng. Gõ lệnh ("help", "đọc clipboard", "mở chatgpt") hoặc bấm nút nhanh.');
        setIgnoreMouse(false);
        chatInputActive = true;
        syncWindowFocusability();
        setTimeout(() => { if ($('b-chat-input')) $('b-chat-input').focus(); }, 40);
      } else if (cmd === 'briefing-now') {
        if (phase !== 'dock') setPhase('dock');
        runButlerUiAction({ action: 'briefing-now', speak: true }, { openToastIfClosed: true, durationMs: 12000 });
      } else if (cmd === 'peer-recall') {
        triggerQuickSummon();
      } else if (cmd === 'reload-ui') {
        window.location.replace(`${window.location.origin}/?hot=1&v=${Date.now()}`);
      }
    });
    const bootStatePromise = window.fairyDesktop.getState
      ? Promise.race([
          window.fairyDesktop.getState().catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), 700)),
        ])
      : Promise.resolve(null);
    refreshDisplayBounds();
    refreshStartupPref();
    syncPrefsUI();
    applyDockPos(customPos);
    bootStageEl.classList.add('hidden');
    layerEl.style.opacity = '0';
    window.fairyDesktop.notifyReady();
    bootStatePromise.then((initialSnap) => {
      if (initialSnap) applyIncomingState(initialSnap);
      layerEl.style.opacity = '1';
      if (isStandbyPortalOnly()) {
        layerEl.dataset.standby = '1';
        setPhase('dock', { instant: true });
      } else {
        delete layerEl.dataset.standby;
        setPhase(phase);
      }
    }).catch(() => {
      layerEl.style.opacity = '1';
      setPhase(phase);
    });
    return;
  }

  syncPrefsUI();
  applyDockPos(customPos);
  setPhase(phase);
})();
