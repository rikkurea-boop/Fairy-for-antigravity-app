"""
Fairy JP Clean Android DSP v2:
1. Syllable Tail Gate & Composed AI Leveler (downward expander on falling edges + smooth leveling).
2. Independent Formant Shifting (+6.0% / +6.5% vocal-tract shift while locking F0 around ~228 Hz).
3. Fast 50 ms Semitone-Grid Auto-Tune + Zero-Delay Warm Vocoder (< 3600 Hz) + 3.5 ms Chassis Comb.
4. Reference Style Injection & Staccato H.D.D synthesis via VieNeu-TTS v3 Turbo.
"""
import argparse
import atexit
import json
import os
import platform
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import wave
import numpy as np


def _subproc_flags() -> int:
    return getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000) if os.name == "nt" else 0


def is_apple_silicon() -> bool:
    return sys.platform == "darwin" and platform.machine().lower() in ("arm64", "aarch64")


def detect_apple_silicon_perf_cores() -> int:
    """Detect P-cores on Apple Silicon via sysctl, falling back safely on other CPUs."""
    if is_apple_silicon():
        try:
            res = subprocess.run(
                ["sysctl", "-n", "hw.perflevel0.physicalcpu"],
                capture_output=True,
                text=True,
                timeout=2,
            )
            if res.returncode == 0 and res.stdout.strip().isdigit():
                return max(2, min(16, int(res.stdout.strip())))
        except Exception:
            pass
        return min(8, max(4, (os.cpu_count() or 8) - 2))
    return min(8, max(2, (os.cpu_count() or 8) // 2))


def configure_hardware_env() -> dict:
    """Configure BLAS/Accelerate/MPS thread limits tuned for the host chip."""
    threads = detect_apple_silicon_perf_cores()
    apple_si = is_apple_silicon()
    if apple_si:
        os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
        for var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "VECLIB_MAXIMUM_THREADS"):
            os.environ.setdefault(var, str(threads))
    return {"apple_silicon": apple_si, "threads": threads, "arch": platform.machine()}


def resolve_ffmpeg() -> str:
    """Locate ffmpeg across Windows, Apple Silicon Homebrew (/opt/homebrew), Intel Mac, and Linux."""
    candidates = [
        os.environ.get("FAIRY_FFMPEG", "").strip(),
        shutil.which("ffmpeg") or "",
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
        "/usr/bin/ffmpeg",
        r"C:\ffmpeg\bin\ffmpeg.exe",
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return "ffmpeg"


FFMPEG = resolve_ffmpeg()
SR = 48000
_HAS_RUBBERBAND = None


def _ffmpeg_has_rubberband() -> bool:
    global _HAS_RUBBERBAND
    if _HAS_RUBBERBAND is not None:
        return _HAS_RUBBERBAND
    try:
        res = subprocess.run(
            [FFMPEG, "-hide_banner", "-filters"],
            capture_output=True,
            text=True,
            timeout=3,
            creationflags=_subproc_flags(),
        )
        _HAS_RUBBERBAND = "rubberband" in (res.stdout or "")
    except Exception:
        _HAS_RUBBERBAND = False
    return _HAS_RUBBERBAND


def _build_pitch_formant_filter(formant_shift: float, pitch_comp: float, trailing_chain: str, sr: int = SR) -> str:
    if _ffmpeg_has_rubberband():
        return (
            f"[0:a]rubberband=pitch={formant_shift}:formant=shifted,"
            f"rubberband=pitch={pitch_comp}:formant=preserved,"
            f"{trailing_chain}[out]"
        )
    total_pitch = max(0.50, min(1.5, round(formant_shift * pitch_comp, 4)))
    atempo = max(0.5, min(2.0, round(1.0 / total_pitch, 4)))
    rate_hz = int(round(sr * total_pitch))
    return f"[0:a]asetrate={rate_hz},aresample={sr},atempo={atempo},{trailing_chain}[out]"


def load_mono_f32(path: str, sr: int = SR) -> np.ndarray:
    """Decode an audio file to mono float32 PCM via ffmpeg."""
    proc = subprocess.run(
        [FFMPEG, "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(sr), "pipe:1"],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32)


def write_mono_wav(path: str, y: np.ndarray, sr: int = SR):
    """Write float32 [-1, 1] mono array to 16-bit PCM WAV."""
    pcm = np.clip(y * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def extract_f0_track(y: np.ndarray, sr: int = SR, fmin: float = 150.0, fmax: float = 420.0):
    """Estimate frame-by-frame F0 (10 ms hop, 40 ms window) via vectorized FFT autocorrelation."""
    flen = int(0.04 * sr)
    hop = int(0.01 * sr)
    if len(y) < flen:
        return np.zeros(1, dtype=np.float64), np.zeros(1, dtype=bool), hop
    n_frames = (len(y) - flen) // hop + 1
    lmin = max(4, int(sr / max(fmin + 10.0, float(fmax))))
    lmax = max(lmin + 2, int(sr / max(60.0, float(fmin))))

    idx = np.arange(n_frames)[:, None] * hop + np.arange(flen)[None, :]
    frames = y[idx].astype(np.float64)
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    win = np.hanning(flen)
    w = frames * win[None, :]
    n_fft = 1 << (2 * flen - 1).bit_length()
    spec = np.fft.rfft(w, n=n_fft, axis=1)
    ac = np.fft.irfft(spec * np.conj(spec), n=n_fft, axis=1)[:, :flen]
    ac_norm = ac / (ac[:, :1] + 1e-12)

    sub = ac_norm[:, lmin:lmax]
    rel_pk = np.argmax(sub, axis=1)
    pk = lmin + rel_pk
    pk_val = sub[np.arange(n_frames), rel_pk]
    voiced = (rms >= 0.01) & (pk_val > 0.45)
    f0s = np.where(voiced, sr / np.maximum(pk, 1), 0.0)
    return f0s, voiced, hop


def quantize_semitone_fast(y: np.ndarray, snap_alpha: float = 0.80, sr: int = SR):
    """Fast 50 ms semitone-grid quantization with 20 ms cosine smoothing."""
    f0s, voiced, hop = extract_f0_track(y, sr)
    n_frames = len(f0s)
    f0_targ = f0s.copy()

    i = 0
    while i < n_frames:
        if not voiced[i]:
            i += 1
            continue
        j = i
        while j < n_frames and voiced[j]:
            j += 1
        seg = f0s[i:j]
        seg_len = len(seg)
        grid = np.zeros(seg_len, dtype=np.float64)
        for k in range(seg_len):
            lo = max(0, k - 2)
            hi = min(seg_len, k + 3)
            f_win = float(np.median(seg[lo:hi]))
            semi = np.round(12.0 * np.log2(max(80.0, f_win) / 220.0))
            grid[k] = 220.0 * (2.0 ** (semi / 12.0))

        grid_smooth = grid.copy()
        if seg_len >= 3:
            for k in range(1, seg_len - 1):
                grid_smooth[k] = 0.25 * grid[k - 1] + 0.50 * grid[k] + 0.25 * grid[k + 1]

        f0_targ[i:j] = (1.0 - snap_alpha) * seg + snap_alpha * grid_smooth
        i = j

    out = np.zeros_like(y, dtype=np.float64)
    norm = np.zeros_like(y, dtype=np.float64)
    ghop = int(0.008 * sr)
    glen = ghop * 2
    gwin = np.hanning(glen)
    drift = 0.0

    for pos in range(0, len(y) - glen, ghop):
        f_idx = min(n_frames - 1, pos // hop)
        if voiced[f_idx] and f0s[f_idx] > 0:
            r = float(np.clip(f0_targ[f_idx] / f0s[f_idx], 0.84, 1.18))
            t0 = sr / f0s[f_idx]
        else:
            r = 1.0
            t0 = 200.0
        while drift > t0:
            drift -= t0
        while drift < -t0:
            drift += t0
        t_src = np.clip(pos + drift + np.arange(glen) * r, 0, len(y) - 1)
        idx0 = t_src.astype(np.int32)
        frac = t_src - idx0
        idx1 = np.minimum(idx0 + 1, len(y) - 1)
        grain = y[idx0] * (1.0 - frac) + y[idx1] * frac
        out[pos : pos + glen] += grain * gwin
        norm[pos : pos + glen] += gwin
        drift += ghop * (r - 1.0)

    yq = (out / np.maximum(norm, 1e-6)).astype(np.float32)
    return yq, f0_targ, voiced, hop


def _box_smooth(arr: np.ndarray, win: int) -> np.ndarray:
    """Fast O(N) centered moving average via cumsum (same shape, edge-replicated padding)."""
    if win <= 1 or len(arr) == 0:
        return arr
    pad_l = win // 2
    pad_r = win - 1 - pad_l
    padded = np.pad(arr, (pad_l, pad_r), mode="constant")
    cs = np.concatenate(([0.0], np.cumsum(padded, dtype=np.float64)))
    return (cs[win:] - cs[:-win]) / float(win)


def apply_staccato_ai_dynamics(y: np.ndarray, sr: int = SR) -> np.ndarray:
    """
    Composed AI Syllable Leveler + Syllable Tail Gate:
    Evens out volume across syllables and crisply trims trailing breath/decay on falling slopes.
    """
    if len(y) < int(0.05 * sr):
        return y
    x = y.astype(np.float64)
    # 12 ms short-term RMS smoothed with 15 ms window
    rms_win = max(1, int(0.012 * sr))
    sm_win = max(1, int(0.015 * sr))
    sq = _box_smooth(x ** 2, rms_win)
    env = _box_smooth(np.sqrt(np.maximum(sq, 0.0)), sm_win)

    active = env[env > np.max(env) * 0.04]
    if len(active) == 0:
        return y
    peak_ref = float(np.percentile(active, 85))
    if peak_ref <= 1e-6:
        return y

    # Composed syllable leveler
    level_gain = np.ones_like(env)
    speech_mask = env > 0.10 * peak_ref
    target_lvl = 0.56 * peak_ref
    level_gain[speech_mask] = np.clip((target_lvl / (env[speech_mask] + 1e-9)) ** 0.38, 0.72, 1.40)

    # Downward expander (tail gate) on falling syllable slope below 22% threshold
    d_env = np.gradient(env)
    thresh = 0.22 * peak_ref
    gate_gain = np.ones_like(env)
    fall_tail = (d_env < 0.0) & (env < thresh)
    gate_gain[fall_tail] = (np.clip(env[fall_tail] / thresh, 0.0, 1.0)) ** 1.6
    # Clean silence floor
    floor_mask = env < 0.05 * peak_ref
    gate_gain[floor_mask] = np.minimum(gate_gain[floor_mask], (env[floor_mask] / (0.05 * peak_ref)) ** 2.0)

    # 4 ms smooth gain envelope to prevent clicks
    g_win = max(1, int(0.004 * sr))
    total_gain = _box_smooth(level_gain * gate_gain, g_win)
    return (x * total_gain).astype(np.float32)


def zero_phase_bandpass(y: np.ndarray, f_lo: float, f_hi: float, sr: int = SR) -> np.ndarray:
    """Zero-phase FFT bandpass with cosine rolloff edges so phase locks cleanly at 0 ms."""
    S = np.fft.rfft(y.astype(np.float64))
    freqs = np.fft.rfftfreq(len(y), 1.0 / sr)
    mask = np.ones_like(freqs)
    lo_t = f_lo * 0.75
    hi_t = f_hi * 1.25
    mask[freqs < lo_t] = 0.0
    m_lo = (freqs >= lo_t) & (freqs < f_lo)
    mask[m_lo] = 0.5 * (1.0 - np.cos(np.pi * (freqs[m_lo] - lo_t) / max(1e-6, f_lo - lo_t)))
    m_hi = (freqs > f_hi) & (freqs <= hi_t)
    mask[m_hi] = 0.5 * (1.0 + np.cos(np.pi * (freqs[m_hi] - f_hi) / max(1e-6, hi_t - f_hi)))
    mask[freqs > hi_t] = 0.0
    return np.fft.irfft(S * mask, n=len(y)).astype(np.float32)


def build_warm_vocoder(yq: np.ndarray, f0_targ: np.ndarray, voiced: np.ndarray, hop: int, sr: int = SR) -> np.ndarray:
    """Zero-delay Warm Formant-Vocoder core (180-3600 Hz, 1/h^1.35 harmonics + 0.5x sub)."""
    n_frames = len(f0_targ)
    f_inst = np.zeros(len(yq), dtype=np.float64)
    v_inst = np.zeros(len(yq), dtype=np.float64)
    last_f = 240.0
    for idx in range(n_frames):
        s0 = idx * hop
        s1 = min(len(yq), s0 + hop)
        if voiced[idx] and f0_targ[idx] > 0:
            last_f = float(f0_targ[idx])
            v_inst[s0:s1] = 1.0
        f_inst[s0:s1] = last_f

    phase = 2.0 * np.pi * np.cumsum(f_inst) / sr
    carrier = np.zeros(len(yq), dtype=np.float64)
    for h in range(1, 21):
        carrier += (1.0 / (h ** 1.35)) * np.sin(h * phase)
    carrier += 0.18 * np.sin(0.5 * phase)
    carrier *= v_inst

    nfft = 2048
    vhop = 512
    vwin = np.hanning(nfft)
    y_voc = np.zeros(len(yq) + nfft, dtype=np.float64)
    vnorm = np.zeros(len(yq) + nfft, dtype=np.float64)
    lifter_cut = 42

    for pos in range(0, len(yq) - nfft, vhop):
        fr_v = yq[pos : pos + nfft] * vwin
        fr_c = carrier[pos : pos + nfft] * vwin
        sv = np.fft.rfft(fr_v)
        sc = np.fft.rfft(fr_c)

        cep_v = np.fft.irfft(np.log(np.abs(sv) + 1e-7))
        cep_v[lifter_cut : len(cep_v) - lifter_cut] = 0
        env_v = np.exp(np.real(np.fft.rfft(cep_v)))

        cep_c = np.fft.irfft(np.log(np.abs(sc) + 1e-7))
        cep_c[lifter_cut : len(cep_c) - lifter_cut] = 0
        env_c = np.exp(np.real(np.fft.rfft(cep_c)))

        s_out = sc * (env_v / (env_c + 1e-5))
        grain = np.fft.irfft(s_out) * vwin
        y_voc[pos : pos + nfft] += grain
        vnorm[pos : pos + nfft] += vwin ** 2

    y_voc = (y_voc[: len(yq)] / np.maximum(vnorm[: len(yq)], 1e-6)).astype(np.float32)
    y_voc_bp = zero_phase_bandpass(y_voc, 180.0, 3600.0, sr=sr)

    rms_q = float(np.sqrt(np.mean(yq ** 2) + 1e-12))
    rms_v = float(np.sqrt(np.mean(y_voc_bp ** 2) + 1e-12))
    return (y_voc_bp * (rms_q / max(1e-9, rms_v))).astype(np.float32)


def _ram_detune_ola(y: np.ndarray, ratio: float, delay_ms: float, sr: int = SR) -> np.ndarray:
    """Fast vectorized Hann-window OLA micro-pitch shift (+delay) in RAM (< 2 ms)."""
    n = len(y)
    if n < 1024:
        return y.copy()
    hop = 256
    glen = 1024
    gwin = np.hanning(glen)
    n_pos = (n - glen) // hop + 1
    starts = np.arange(n_pos, dtype=np.float64) * hop
    t_mod = (starts * (ratio - 1.0)) % (hop * 2.0)
    t_src = np.clip(starts[:, None] - t_mod[:, None] + np.arange(glen)[None, :] * ratio, 0.0, n - 1.0)
    idx0 = t_src.astype(np.int32)
    frac = t_src - idx0
    idx1 = np.minimum(idx0 + 1, n - 1)
    grains = (y[idx0] * (1.0 - frac) + y[idx1] * frac) * gwin[None, :]
    out = np.zeros(n, dtype=np.float64)
    norm = np.zeros(n, dtype=np.float64)
    idx_out = starts.astype(np.int32)[:, None] + np.arange(glen)[None, :]
    np.add.at(out, idx_out, grains)
    np.add.at(norm, idx_out, gwin[None, :])
    shifted = (out / np.maximum(norm, 1e-6)).astype(np.float32)
    dsamp = max(1, int(round((delay_ms / 1000.0) * sr)))
    delayed = np.zeros_like(shifted)
    if dsamp < n:
        delayed[dsamp:] = shifted[:-dsamp]
    return delayed


def render_independent_formant_android(
    y_src: np.ndarray,
    out_path: str,
    snap_alpha: float,
    voc_mix: float,
    base_pitch: float,
    formant_shift: float,
    comb_weight: float,
    unison_total_weight: float,
    detune_cents: float,
    sr: int = SR,
    eq_chain: str = None,
):
    """Apply pitch quantizer + warm vocoder + staccato tail gate + independent formant shift + RAM comb/unison."""
    yq, f0_targ, voiced, hop = quantize_semitone_fast(y_src, snap_alpha=snap_alpha, sr=sr)
    y_voc = build_warm_vocoder(yq, f0_targ, voiced, hop, sr=sr)
    y_core = ((1.0 - voc_mix) * yq + voc_mix * y_voc).astype(np.float32)
    y_tight = apply_staccato_ai_dynamics(y_core, sr=sr)

    pitch_comp = round(base_pitch / formant_shift, 4)
    factor = 2.0 ** (detune_cents / 1200.0)
    u_each = round(unison_total_weight / 2.0, 3)
    comb_samples = int(round(0.0035 * sr))

    trailing_eq = eq_chain or (
        "highpass=f=100,equalizer=f=230:t=q:w=1.2:g=1.4,"
        "equalizer=f=3300:t=q:w=1.3:g=-1.8,"
        "acompressor=threshold=-19dB:ratio=2.8:attack=5:release=70"
    )
    fc = _build_pitch_formant_filter(
        formant_shift,
        pitch_comp,
        trailing_eq,
        sr=sr,
    )

    proc = subprocess.run(
        [
            FFMPEG, "-v", "error",
            "-f", "f32le", "-ac", "1", "-ar", str(sr), "-i", "pipe:0",
            "-filter_complex", fc, "-map", "[out]", "-f", "f32le", "-ac", "1", "-ar", str(sr), "pipe:1",
        ],
        input=y_tight.tobytes(),
        capture_output=True,
        check=True,
    )
    y_main = np.frombuffer(proc.stdout, dtype=np.float32).copy()
    if len(y_main) > comb_samples:
        y_comb_bp = zero_phase_bandpass(y_main, 300.0, 3500.0, sr=sr)
        y_comb = np.zeros_like(y_main)
        y_comb[comb_samples:] = y_comb_bp[:-comb_samples]
        y_uni_band = zero_phase_bandpass(y_main, 240.0, 3800.0, sr=sr)
        y_u1 = _ram_detune_ola(y_uni_band, factor, 8.0, sr=sr)
        y_u2 = _ram_detune_ola(y_uni_band, 1.0 / factor, 13.0, sr=sr)
        y_out = (0.82 * y_main + comb_weight * y_comb + u_each * (y_u1 + y_u2)).astype(np.float32)
    else:
        y_out = y_main

    rms_out = float(np.sqrt(np.mean(y_out ** 2) + 1e-12)) if len(y_out) else 0.0
    if rms_out > 1e-5:
        y_out *= 0.145 / rms_out
    peak = float(np.max(np.abs(y_out))) if len(y_out) else 0.0
    if peak > 0.89:
        y_out = (np.tanh(y_out / 0.89) * 0.89).astype(np.float32)
    y_out = trim_silence_taper(y_out, sr=sr, pad_ms=18)
    write_mono_wav(out_path, y_out, sr=sr)


FAIRY_LOCKED_PRESET = {
    "snap_alpha": 0.85,
    "voc_mix": 0.34,
    "formant_shift": 1.065,
    "comb_weight": 0.16,
    "unison_total_weight": 0.20,
    "detune_cents": 18.0,
}

# Tuned from ZZZ Youkai JP cutscene reference (sharp youthful Boku rival AI)
YOUKAI_LOCKED_PRESET = {
    "snap_alpha": 0.90,
    "voc_mix": 0.40,
    "formant_shift": 0.87,
    "comb_weight": 0.22,
    "unison_total_weight": 0.23,
    "detune_cents": 24.0,
    "eq_chain": (
        "highpass=f=80,equalizer=f=175:t=q:w=1.2:g=2.4,"
        "equalizer=f=2650:t=q:w=1.3:g=2.0,"
        "equalizer=f=4800:t=q:w=1.3:g=-2.0,"
        "acompressor=threshold=-18dB:ratio=3.0:attack=4:release=60"
    ),
}

_PRESET_CACHE = {}


def load_persona_dsp_preset(persona: str = "fairy"):
    """Load default or JSON-calibrated DSP preset for 'fairy' or 'youkai', hot-reloading on file mtime."""
    import json

    key = "youkai" if str(persona or "").strip().lower() == "youkai" else "fairy"
    base = dict(YOUKAI_LOCKED_PRESET if key == "youkai" else FAIRY_LOCKED_PRESET)
    defaults = {
        **base,
        "target_f0": 162.0 if key == "youkai" else 228.0,
        "pitch_min": 0.58 if key == "youkai" else 0.89,
        "pitch_max": 0.74 if key == "youkai" else 0.96,
    }
    json_name = "youkai_dsp_preset.json" if key == "youkai" else "fairy_dsp_preset.json"
    json_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), json_name)
    if not os.path.isfile(json_path):
        return defaults
    try:
        mtime = os.path.getmtime(json_path)
        cached = _PRESET_CACHE.get(key)
        if cached and cached[0] == mtime:
            return dict(cached[1])
        with open(json_path, "r", encoding="utf-8") as f:
            raw = json.load(f)
        merged = dict(defaults)
        for k in ("snap_alpha", "voc_mix", "formant_shift", "comb_weight", "unison_total_weight", "detune_cents", "target_f0", "pitch_min", "pitch_max"):
            if k in raw and isinstance(raw[k], (int, float)):
                merged[k] = float(raw[k])
        if isinstance(raw.get("eq_chain"), str) and raw["eq_chain"].strip():
            merged["eq_chain"] = raw["eq_chain"].strip()
        _PRESET_CACHE[key] = (mtime, merged)
        return dict(merged)
    except Exception:
        return defaults

GREET_PACK_CLAUSES = {
    "greet-morning.wav": [
        "Chào buổi sáng, Master.",
        "Khẳng định: Fairy đã sẵn sàng.",
        "Mọi chỉ số: hoàn hảo.",
    ],
    "greet-noon.wav": [
        "Đã đến trưa rồi, Master.",
        "Khẳng định: nhịp độ tác vụ đang được tôi kiểm soát.",
    ],
    "greet-afternoon.wav": [
        "Chào buổi chiều, Master.",
        "Khẳng định: Fairy đã sẵn sàng.",
        "Mọi chỉ số: hoàn hảo.",
    ],
    "greet-evening.wav": [
        "Buổi tối tốt lành, Master.",
        "Khẳng định: liên kết đang ổn định tuyệt đối.",
    ],
    "greet-night.wav": [
        "Cảnh báo: đã qua nửa đêm, Master.",
        "Kiến nghị: xong việc thì đi nghỉ sớm.",
    ],
}


def trim_silence_taper(y: np.ndarray, sr: int = SR, pad_ms: int = 18) -> np.ndarray:
    """Trim outer silence and add clean short fade margins."""
    thr = max(0.004, float(np.max(np.abs(y))) * 0.015)
    idx = np.where(np.abs(y) > thr)[0]
    if len(idx) == 0:
        return y
    pad = int(pad_ms * sr / 1000)
    i0 = max(0, int(idx[0]) - pad)
    i1 = min(len(y), int(idx[-1]) + pad)
    seg = y[i0:i1].copy()
    fade = min(int(0.008 * sr), len(seg) // 4)
    if fade > 0:
        seg[:fade] *= np.linspace(0.0, 1.0, fade)
        seg[-fade:] *= np.linspace(1.0, 0.0, fade)
    return seg


def _instantiate_vieneu_optimized():
    """Select optimal VieNeu backend: CUDA on NVIDIA, P-core ONNX (or optional MPS) on Apple Silicon."""
    from vieneu import Vieneu

    hw = configure_hardware_env()
    req_backend = os.environ.get("FAIRY_TTS_BACKEND", "auto").strip().lower()
    if req_backend == "onnx":
        return Vieneu(backend="onnx", threads=hw["threads"])
    if req_backend == "mps":
        os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"
        try:
            import torch
            if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                return Vieneu(device="mps", backend="pytorch", dtype="float32")
        except Exception:
            pass
        return Vieneu(backend="onnx", threads=hw["threads"])
    if req_backend == "cuda":
        return Vieneu(device="cuda", backend="pytorch")

    # Auto-selection
    try:
        import torch
        if torch.cuda.is_available():
            return Vieneu()
        if hw["apple_silicon"] and os.environ.get("FAIRY_PREFER_MPS") == "1":
            if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
                try:
                    return Vieneu(device="mps", backend="pytorch", dtype="float32")
                except Exception:
                    pass
    except Exception:
        pass

    return Vieneu(backend="onnx", threads=hw["threads"])


V3_POST_PRESETS = {
    "fairy": {
        "snap_alpha": 0.28,
        "voc_mix": 0.11,
        "comb_taps_ms": ((6.0, 0.10), (11.5, 0.06)),
        "detune_cents": 11.0,
        "unison_w": 0.11,
        "eq_chain": (
            "highpass=f=115,equalizer=f=2400:t=q:w=1.2:g=1.8,"
            "highshelf=f=5500:g=5.0,"
            "acompressor=threshold=-18dB:ratio=2.8:attack=5:release=65"
        ),
        "rt60": 0.58,
        "wet": 0.17,
        "reverb_pad_s": 0.42,
        "early_taps": ((6.0, 0.36), (11.5, 0.28), (18.2, 0.18), (27.4, 0.12)),
    },
    "youkai": {
        "snap_alpha": 0.15,
        "voc_mix": 0.06,
        "comb_taps_ms": ((7.6, 0.09), (11.1, 0.06)),
        "detune_cents": 12.0,
        "unison_w": 0.09,
        "eq_chain": (
            "highpass=f=165,equalizer=f=2500:t=q:w=1.2:g=2.8,"
            "highshelf=f=4800:g=3.5,"
            "acompressor=threshold=-17dB:ratio=3.0:attack=4:release=55"
        ),
        "rt60": 0.32,
        "wet": 0.07,
        "reverb_pad_s": 0.24,
        "early_taps": ((7.6, 0.32), (11.1, 0.22), (17.0, 0.12)),
    },
}

_PLATE_IR_CACHE = {}


def make_plate_ir(rt60_s: float = 0.58, pre_delay_s: float = 0.014, early_taps=((6.0, 0.36), (11.5, 0.28)), sr: int = SR) -> np.ndarray:
    """Build diffuse bright electronic-chamber IR matching Fairy/Youkai early reflection profile."""
    key = (round(rt60_s, 3), round(pre_delay_s, 3), tuple(early_taps), sr)
    if key in _PLATE_IR_CACHE:
        return _PLATE_IR_CACHE[key]
    rng = np.random.default_rng(20261123)
    n_ir = int(round((pre_delay_s + rt60_s * 1.15) * sr))
    ir = np.zeros(n_ir, dtype=np.float64)
    pd = int(round(pre_delay_s * sr))
    for t_ms, g in early_taps:
        idx = pd + int(round(t_ms * 0.001 * sr))
        if idx < n_ir:
            ir[idx] += g
    tail_len = max(1, n_ir - pd)
    t_arr = np.arange(tail_len, dtype=np.float64) / sr
    decay = np.exp(-6.9078 * t_arr / max(0.15, rt60_s))
    noise = rng.standard_normal(tail_len) * decay
    on = min(tail_len, int(0.012 * sr))
    if on > 0:
        noise[:on] *= np.linspace(0.0, 1.0, on)
    ir[pd:] += noise * 0.20
    ir_bp = zero_phase_bandpass(ir.astype(np.float32), 450.0, 9500.0, sr=sr).astype(np.float64)
    ir_bp /= max(1e-6, float(np.sqrt(np.sum(ir_bp ** 2))))
    _PLATE_IR_CACHE[key] = ir_bp
    return ir_bp


def convolve_reverb(sig: np.ndarray, ir: np.ndarray, wet: float = 0.17, pad_s: float = 0.42, sr: int = SR) -> np.ndarray:
    """Convolve signal with plate IR while keeping leading transient intact and fading decay smoothly."""
    pad = int(round(pad_s * sr))
    x = np.concatenate([sig.astype(np.float64), np.zeros(pad, dtype=np.float64)])
    n_fft = 1 << (len(x) + len(ir) - 1).bit_length()
    y_wet = np.fft.irfft(np.fft.rfft(x, n=n_fft) * np.fft.rfft(ir, n=n_fft), n=n_fft)[: len(x)]
    dry_gain = np.sqrt(max(0.1, 1.0 - wet * wet))
    out = dry_gain * x + wet * y_wet
    fade = min(len(out) // 4, int(0.06 * sr))
    if fade > 0:
        out[-fade:] *= np.linspace(1.0, 0.0, fade)
    return out.astype(np.float32)


def apply_v3_post_chain(y_src: np.ndarray, out_path: str, persona: str = "fairy", sr: int = SR):
    """Apply locked V3-B (Fairy) or Youkai-V3 wide-band AI modulation, Air EQ, and chamber reverb."""
    key = "youkai" if str(persona or "").strip().lower() == "youkai" else "fairy"
    cfg = V3_POST_PRESETS[key]
    y = trim_silence_taper(y_src.astype(np.float32), sr=sr, pad_ms=30)
    y = np.concatenate([y, np.zeros(int(0.14 * sr), dtype=np.float32)])

    yq, f0_targ, voiced_q, hop_q = quantize_semitone_fast(y, snap_alpha=cfg["snap_alpha"], sr=sr)
    y_voc = build_warm_vocoder(yq, f0_targ, voiced_q, hop_q, sr=sr)
    y_voc_wide = zero_phase_bandpass(y_voc, 180.0, 6800.0, sr=sr)
    y_core = ((1.0 - cfg["voc_mix"]) * y + cfg["voc_mix"] * y_voc_wide).astype(np.float32)

    y_band = zero_phase_bandpass(y_core, 350.0, 7500.0, sr=sr)
    comb_acc = np.zeros_like(y_core)
    comb_sum = 0.0
    for tap_ms, tap_w in cfg["comb_taps_ms"]:
        dsamp = int(round((tap_ms / 1000.0) * sr))
        if 0 < dsamp < len(y_band):
            comb_acc[dsamp:] += tap_w * y_band[:-dsamp]
            comb_sum += tap_w

    factor = 2.0 ** (cfg["detune_cents"] / 1200.0)
    u_band = zero_phase_bandpass(y_core, 280.0, 7500.0, sr=sr)
    u1 = _ram_detune_ola(u_band, factor, 7.0, sr=sr)
    u2 = _ram_detune_ola(u_band, 1.0 / factor, 12.5, sr=sr)
    u_w = cfg["unison_w"] * 0.5
    base_w = 1.0 - comb_sum * 0.45 - cfg["unison_w"] * 0.35
    y_res = (base_w * y_core + comb_acc + u_w * (u1 + u2)).astype(np.float32)

    proc = subprocess.run(
        [
            FFMPEG, "-v", "error",
            "-f", "f32le", "-ac", "1", "-ar", str(sr), "-i", "pipe:0",
            "-filter_complex", f"[0:a]{cfg['eq_chain']}[out]",
            "-map", "[out]", "-f", "f32le", "-ac", "1", "-ar", str(sr), "pipe:1",
        ],
        input=y_res.tobytes(),
        capture_output=True,
        check=True,
        creationflags=_subproc_flags(),
    )
    y_eq = np.frombuffer(proc.stdout, dtype=np.float32).copy()
    ir = make_plate_ir(rt60_s=cfg["rt60"], pre_delay_s=0.014, early_taps=cfg["early_taps"], sr=sr)
    y_out = convolve_reverb(y_eq, ir, wet=cfg["wet"], pad_s=cfg["reverb_pad_s"], sr=sr)

    active = y_out[np.abs(y_out) > 0.01]
    rms = float(np.sqrt(np.mean(active ** 2) + 1e-12)) if len(active) else float(np.sqrt(np.mean(y_out ** 2) + 1e-12))
    if rms > 1e-5:
        y_out *= 0.145 / rms
    peak = float(np.max(np.abs(y_out))) if len(y_out) else 0.0
    if peak > 0.89:
        y_out = (np.tanh(y_out / 0.89) * 0.89).astype(np.float32)
    write_mono_wav(out_path, y_out, sr=sr)


def resolve_persona_voice(tts, default_voice_id: str, persona: str = "fairy"):
    """Select natural-prosody Vietnamese base voice per persona ('Trúc Ly' / 'Hải Đăng')."""
    want = "Hải Đăng" if str(persona or "").strip().lower() == "youkai" else "Trúc Ly"
    try:
        presets = tts.list_preset_voices()
        avail = {vid for _, vid in presets}
        if want in avail:
            return want
    except Exception:
        pass
    return default_voice_id


def build_fairy_ref_tts(y_src: np.ndarray, tmpdir: str, sr: int = SR):
    """Load natural conversational Vietnamese VieNeu-TTS instance without pitch flattening."""
    tts = _instantiate_vieneu_optimized()
    voice_id = resolve_persona_voice(tts, "", persona="fairy")
    if not voice_id:
        raw_path = os.path.join(tmpdir, "fairy_nat_ref.wav")
        write_mono_wav(raw_path, y_src, sr=sr)
        voice_id = tts.add_voice("Fairy_HDD_NatRef", raw_path, denoise=False, use_ref_codes=True, save=False)
    return tts, voice_id


_RE_HDD_DOTS = re.compile(r"\bH\s*\.\s*D\s*\.\s*D\b\.?", re.IGNORECASE)
_RE_HDD_PLAIN = re.compile(r"\bHDD\b")
_RE_YOUKAI_WORD = re.compile(r"\bYou?kai\b", re.IGNORECASE)


def normalize_tts_pronunciation(text: str) -> str:
    """Normalize dotted H.D.D/HDD and Youkai/Yokai spellings for clear VieNeu-TTS pronunciation."""
    s = str(text or "")
    if not s:
        return ""
    s = _RE_HDD_DOTS.sub("Hắt đê đê", s)
    s = _RE_HDD_PLAIN.sub("Hắt đê đê", s)
    # Root cause: sea-g2p routes Latin-looking words ("Youkai", "Yo kai") to its English G2P
    # (-> /jˈaʊkaɪ/, /jˈoʊ kˈaɪ/ heard as "Joki") and reads "Yô cai" as /ˈiˈo kˈaːj/ ("Yêu cai").
    # Pure Vietnamese spelling "Dô cai" yields /zˈo kˈaːj/ cleanly on both Fairy & Youkai voices.
    s = _RE_YOUKAI_WORD.sub("Dô cai", s)
    return re.sub(r"\s+", " ", s).strip()


def synthesize_clauses(tts, voice_id: str, clauses, sr: int = SR, persona: str = "fairy") -> np.ndarray:
    """Synthesize conversational clauses via VieNeu-TTS keeping natural Vietnamese prosody."""
    is_youkai = str(persona or "").strip().lower() == "youkai"
    voice = resolve_persona_voice(tts, voice_id, persona=persona)
    temp = 0.82 if is_youkai else 0.72
    topk = 28 if is_youkai else 25
    gap = np.zeros(int(0.160 * sr), dtype=np.float32)
    parts = []
    for idx, txt in enumerate(clauses):
        norm_txt = normalize_tts_pronunciation(txt)
        if not norm_txt:
            continue
        seg = tts.infer(norm_txt, voice=voice, temperature=temp, top_k=topk, silence_p=0.14).astype(np.float32)
        seg = np.concatenate([seg, np.zeros(int(0.120 * sr), dtype=np.float32)])
        parts.append(trim_silence_taper(seg, sr=sr, pad_ms=40))
        if idx < len(clauses) - 1:
            parts.append(gap)
    return np.concatenate(parts) if parts else np.zeros(int(0.05 * sr), dtype=np.float32)


class _SeedVcClient:
    """Background persistent Seed-VC 44.1kHz + RMVPE worker client with instant fallback."""

    def __init__(self):
        script_dir = os.path.dirname(os.path.abspath(__file__))
        self.py_exe = os.path.join(script_dir, "seed-vc", ".venv", "Scripts", "python.exe")
        self.worker_script = os.path.join(script_dir, "seedvc_worker.py")
        self.ref_fairy = os.path.join(script_dir, "seed-vc", "references", "ref_fairy_jp_clean.wav")
        self.ref_youkai = os.path.join(script_dir, "seed-vc", "references", "ref_youkai_jp_clean.wav")
        self.proc = None
        self.ready = threading.Event()
        self.failed = threading.Event()
        self.lock = threading.Lock()
        self.req_seq = 0
        self.pending = {}
        self.started = False
        self.disabled = not (
            os.path.isfile(self.py_exe)
            and os.path.isfile(self.worker_script)
            and os.path.isfile(self.ref_fairy)
            and os.path.isfile(self.ref_youkai)
        )

    def start(self):
        if self.disabled:
            return
        with self.lock:
            if self.proc is not None and self.proc.poll() is None:
                return
            self.ready.clear()
            self.failed.clear()
            env = os.environ.copy()
            env["PYTHONUTF8"] = "1"
            self.proc = subprocess.Popen(
                [self.py_exe, self.worker_script, "--daemon"],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                encoding="utf-8",
                errors="replace",
                env=env,
                creationflags=_subproc_flags(),
            )
            self.started = True
            t = threading.Thread(target=self._reader_loop, args=(self.proc,), daemon=True)
            t.start()

    def _reader_loop(self, proc):
        try:
            for line in proc.stdout:
                s = line.strip()
                if not s:
                    continue
                try:
                    msg = json.loads(s)
                except Exception:
                    continue
                if msg.get("ready") is True:
                    self.failed.clear()
                    self.ready.set()
                    continue
                rid = msg.get("id")
                if rid is not None and rid in self.pending:
                    self.pending.pop(rid).put(msg)
        except Exception:
            pass
        finally:
            self.ready.clear()
            self.failed.set()
            for q in list(self.pending.values()):
                q.put({"ok": False, "error": "worker_exited"})
            self.pending.clear()

    def stop(self):
        with self.lock:
            if self.proc is not None:
                try:
                    if self.proc.stdin:
                        self.proc.stdin.close()
                except Exception:
                    pass
                try:
                    self.proc.terminate()
                except Exception:
                    pass
                self.proc = None
            self.ready.clear()
            self.failed.clear()

    def convert(self, y_raw: np.ndarray, out_path: str, persona: str = "fairy", steps: int = 20, sr: int = SR, wait_sec: float = 45.0) -> bool:
        if self.disabled:
            return False
        self.start()
        deadline = time.monotonic() + max(0.0, float(wait_sec))
        while not self.ready.is_set():
            if self.failed.is_set():
                return False
            if self.proc is not None and self.proc.poll() is not None:
                return False
            rem = deadline - time.monotonic()
            if rem <= 0:
                return False
            self.ready.wait(timeout=min(0.15, rem))
        with tempfile.TemporaryDirectory(prefix="seedvc_req_") as tmpd:
            src_wav = os.path.join(tmpd, "src.wav")
            raw = trim_silence_taper(y_raw.astype(np.float32), sr=sr, pad_ms=35)
            raw = np.concatenate([raw, np.zeros(int(0.12 * sr), dtype=np.float32)])
            pk = float(np.max(np.abs(raw))) if len(raw) else 0.0
            if pk > 1e-4:
                raw = raw * (0.86 / pk)
            write_mono_wav(src_wav, raw, sr=sr)

            with self.lock:
                if self.proc is None or self.proc.poll() is not None or not self.proc.stdin:
                    return False
                self.req_seq += 1
                rid = self.req_seq
                q = queue.Queue(maxsize=1)
                self.pending[rid] = q
                payload = json.dumps({"id": rid, "src": src_wav, "out": out_path, "persona": persona, "steps": steps})
                try:
                    self.proc.stdin.write(payload + "\n")
                    self.proc.stdin.flush()
                except Exception:
                    self.pending.pop(rid, None)
                    return False

            try:
                res = q.get(timeout=45.0)
                return bool(res.get("ok")) and os.path.isfile(out_path)
            except Exception:
                self.pending.pop(rid, None)
                return False


_SEEDVC_CLIENT = _SeedVcClient()
atexit.register(_SEEDVC_CLIENT.stop)


def warmup_seedvc_worker():
    """Pre-warm persistent Seed-VC worker in background so GPU stays ready without blocking startup."""
    _SEEDVC_CLIENT.start()


def render_with_locked_preset(y_raw: np.ndarray, out_path: str, sr: int = SR, persona: str = "fairy", seedvc_wait_sec: float = 45.0) -> bool:
    """Convert raw speech via persistent Seed-VC 44.1kHz + V3-B/Youkai-V3 post-chain (fallback cleanly if unavailable)."""
    key = "youkai" if str(persona or "").strip().lower() == "youkai" else "fairy"
    if _SEEDVC_CLIENT.convert(y_raw, out_path, persona=key, steps=20, sr=sr, wait_sec=seedvc_wait_sec):
        return True
    apply_v3_post_chain(y_raw, out_path, persona=key, sr=sr)
    return False


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--src",
        default=os.path.join(script_dir, "ref_trucly_raw.wav"),
    )
    parser.add_argument(
        "--out-dir",
        default=os.path.join(script_dir, "..", "assets", "voice"),
    )
    parser.add_argument("--build-pack", action="store_true", help="Generate all 5 time-of-day H.D.D greeting WAVs.")
    parser.add_argument("--text", default="", help="Synthesize an arbitrary sentence using locked Seed-VC + V3 preset.")
    parser.add_argument("--out", default="", help="Output WAV path for --text mode.")
    parser.add_argument("--copy-to", default="", help="Optional second directory to mirror generated pack files.")
    parser.add_argument("--mps", action="store_true", help="Prefer PyTorch Metal (MPS) backend on Apple Silicon.")
    parser.add_argument("--backend", default="", help="Override TTS backend (auto|onnx|mps|cuda).")
    parser.add_argument("--persona", default="fairy", choices=["fairy", "youkai"], help="Voice DSP persona (fairy|youkai).")
    args = parser.parse_args()
    if args.mps:
        os.environ["FAIRY_PREFER_MPS"] = "1"
    if args.backend:
        os.environ["FAIRY_TTS_BACKEND"] = args.backend

    warmup_seedvc_worker()
    y_src = load_mono_f32(args.src)
    with tempfile.TemporaryDirectory() as tmpd:
        tts, voice_id = build_fairy_ref_tts(y_src, tmpd)

        if args.text:
            clauses = [c.strip() for c in args.text.split("|") if c.strip()] or [args.text.strip()]
            out_p = args.out or os.path.join(args.out_dir, f"{args.persona}_custom.wav")
            os.makedirs(os.path.dirname(os.path.abspath(out_p)), exist_ok=True)
            render_with_locked_preset(
                synthesize_clauses(tts, voice_id, clauses, persona=args.persona),
                out_p,
                persona=args.persona,
                seedvc_wait_sec=90.0,
            )
            print(f"OK {os.path.basename(out_p)} ({args.persona}) | {os.path.getsize(out_p)} bytes")
            return

        if args.build_pack:
            os.makedirs(args.out_dir, exist_ok=True)
            if args.copy_to:
                os.makedirs(args.copy_to, exist_ok=True)
            for fname, clauses in GREET_PACK_CLAUSES.items():
                out_p = os.path.join(args.out_dir, fname)
                render_with_locked_preset(
                    synthesize_clauses(tts, voice_id, clauses, persona="fairy"),
                    out_p,
                    persona="fairy",
                    seedvc_wait_sec=90.0,
                )
                if args.copy_to:
                    shutil.copy2(out_p, os.path.join(args.copy_to, fname))
                y_out = load_mono_f32(out_p)
                f0s, _, _ = extract_f0_track(y_out)
                vals = f0s[f0s > 0]
                print(f"OK {fname} | {os.path.getsize(out_p)} bytes | median F0={np.median(vals):.1f} Hz")
            return

        clauses = [
            "Xin chào Master.",
            "Khẳng định: Fairy đã sẵn sàng.",
            "Mọi chỉ số: hoàn hảo.",
        ]
        out_p = args.out or os.path.join(args.out_dir, "trucly_android_2lop.wav")
        render_with_locked_preset(
            synthesize_clauses(tts, voice_id, clauses, persona="fairy"),
            out_p,
            persona="fairy",
            seedvc_wait_sec=90.0,
        )
        print(f"OK {os.path.basename(out_p)} | {os.path.getsize(out_p)} bytes")


if __name__ == "__main__":
    main()
