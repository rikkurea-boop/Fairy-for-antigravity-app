"""
Hieu chinh am sac giong Fairy / Youkai bang khoang cach am hoc so voi mau tieng Nhat trong game.

Vi VieNeu-TTS la mo hinh tieng Viet/Anh thuan, cong cu nay tach "van tay am hoc" doc lap ngon ngu
tu file mau tieng Nhat cua Fairy/Youkai (trung vi F0, do phang ngu dieu IQR, phổ LTAS 16 dai log
tu 120-7200 Hz, trong tam pho spectral centroid, va do sang am 2-6 kHz) roi toi uu hoa tham so
chuoi DSP (`tune_fairy_jp.py`) tren mau tieng Viet sao cho khop nhat ma van giu nguyen do ro tieng Viet.
"""
import argparse
import json
import os
import sys
import tempfile
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import tune_fairy_jp as tf  # noqa: E402

SR = tf.SR


def slice_audio(y: np.ndarray, start_sec: float = 0.0, end_sec: float = 0.0, max_sec: float = 12.0, sr: int = SR) -> np.ndarray:
    """Slice audio window safely within bounds and cap max duration."""
    s0 = max(0, int(round(max(0.0, start_sec) * sr)))
    s1 = int(round(end_sec * sr)) if end_sec > start_sec else len(y)
    seg = y[s0:min(len(y), s1)]
    max_samples = int(max(1.0, max_sec) * sr)
    if len(seg) > max_samples:
        seg = seg[:max_samples]
    return seg.astype(np.float32)


def extract_acoustic_profile(y: np.ndarray, sr: int = SR, fmin: float = 95.0, fmax: float = 460.0) -> dict:
    """Extract language-independent vocal timbre features from active frames."""
    y_trim = tf.trim_silence_taper(y.astype(np.float32), sr=sr, pad_ms=20)
    f0s, voiced, _ = tf.extract_f0_track(y_trim, sr=sr, fmin=fmin, fmax=fmax)
    vals = f0s[(f0s > 0) & voiced]
    f0_median = float(np.median(vals)) if len(vals) else 220.0
    f0_iqr = float(np.percentile(vals, 75) - np.percentile(vals, 25)) if len(vals) >= 4 else 24.0

    # Active-frame LTAS across 16 log-spaced bands (120 .. 7200 Hz)
    nfft = 2048
    hop = 512
    win = np.hanning(nfft)
    spectra = []
    for pos in range(0, max(1, len(y_trim) - nfft + 1), hop):
        fr = y_trim[pos : pos + nfft]
        if len(fr) < nfft:
            break
        rms = float(np.sqrt(np.mean(fr ** 2)))
        if rms < 0.012:
            continue
        mag = np.abs(np.fft.rfft(fr * win))
        spectra.append(mag ** 2)

    if not spectra:
        mag = np.abs(np.fft.rfft(y_trim[: min(len(y_trim), nfft)], n=nfft))
        spectra = [mag ** 2]

    avg_pow = np.mean(np.stack(spectra, axis=0), axis=0) + 1e-12
    freqs = np.fft.rfftfreq(nfft, d=1.0 / sr)
    edges = np.geomspace(120.0, min(7200.0, sr * 0.48), 17)
    bands_db = []
    for i in range(16):
        m = (freqs >= edges[i]) & (freqs < edges[i + 1])
        e = float(np.mean(avg_pow[m])) if np.any(m) else 1e-12
        bands_db.append(10.0 * np.log10(e + 1e-12))
    ltas = np.array(bands_db, dtype=np.float64)
    ltas_norm = ltas - np.mean(ltas)

    # Spectral centroid & high-to-low brightness ratio
    valid = (freqs >= 120.0) & (freqs <= 7200.0)
    w_pow = avg_pow[valid]
    centroid = float(np.sum(freqs[valid] * w_pow) / max(1e-12, float(np.sum(w_pow))))

    lo_m = (freqs >= 200.0) & (freqs < 1000.0)
    hi_m = (freqs >= 2000.0) & (freqs < 6000.0)
    lo_e = float(np.sum(avg_pow[lo_m])) + 1e-12
    hi_e = float(np.sum(avg_pow[hi_m])) + 1e-12
    brightness_db = float(10.0 * np.log10(hi_e / lo_e))

    return {
        "f0_median": round(f0_median, 2),
        "f0_iqr": round(f0_iqr, 2),
        "centroid_hz": round(centroid, 1),
        "brightness_db": round(brightness_db, 2),
        "ltas_norm": ltas_norm.tolist(),
        "voiced_frames": int(len(vals)),
    }


def acoustic_distance(cand: dict, ref: dict) -> float:
    """Compute perceptual timbre mismatch score (lower is closer to JP reference)."""
    f0_err = abs(np.log2(max(60.0, cand["f0_median"]) / max(60.0, ref["f0_median"])))
    iqr_err = abs(cand["f0_iqr"] - ref["f0_iqr"]) / max(30.0, ref["f0_iqr"])
    ltas_err = float(np.mean(np.abs(np.array(cand["ltas_norm"]) - np.array(ref["ltas_norm"])))) / 8.0
    cent_err = abs(np.log2(max(200.0, cand["centroid_hz"]) / max(200.0, ref["centroid_hz"])))
    bright_err = abs(cand["brightness_db"] - ref["brightness_db"]) / 10.0
    return float(1.7 * f0_err + 0.35 * iqr_err + 1.0 * ltas_err + 0.45 * cent_err + 0.25 * bright_err)


def evaluate_params(y_vi: np.ndarray, syn_f0: float, params: dict, ref_prof: dict, tmp_wav: str, bounds: dict, fmin: float, fmax: float):
    """Render candidate Vietnamese clip with DSP params and score against JP profile."""
    auto_pitch = round(
        float(np.clip(params["target_f0"] / max(130.0, syn_f0), bounds["pitch_min"], bounds["pitch_max"])),
        4,
    )
    tf.render_independent_formant_android(
        y_vi,
        tmp_wav,
        snap_alpha=round(float(params["snap_alpha"]), 3),
        voc_mix=round(float(params["voc_mix"]), 3),
        base_pitch=auto_pitch,
        formant_shift=round(float(params["formant_shift"]), 4),
        comb_weight=round(float(params["comb_weight"]), 3),
        unison_total_weight=round(float(params["unison_total_weight"]), 3),
        detune_cents=round(float(params["detune_cents"]), 2),
        sr=SR,
        eq_chain=params.get("eq_chain"),
    )
    y_cand = tf.load_mono_f32(tmp_wav, sr=SR)
    prof = extract_acoustic_profile(y_cand, sr=SR, fmin=fmin, fmax=fmax)
    return acoustic_distance(prof, ref_prof), prof, y_cand


def calibrate_against_jp(ref_jp_path: str, sample_vi_path: str, persona: str = "fairy", start_sec: float = 0.0, end_sec: float = 0.0, iters: int = 12, save_json: bool = False, out_ab: str = ""):
    """Run coordinate search optimization aligning Vietnamese DSP timbre toward clean JP reference audio."""
    is_youkai = str(persona or "").strip().lower() == "youkai"
    fmin = 95.0 if is_youkai else 140.0
    fmax = 420.0 if is_youkai else 480.0

    y_jp_full = tf.load_mono_f32(ref_jp_path, sr=SR)
    y_jp = slice_audio(y_jp_full, start_sec=start_sec, end_sec=end_sec, max_sec=14.0, sr=SR)
    y_vi_full = tf.load_mono_f32(sample_vi_path, sr=SR)
    y_vi = slice_audio(y_vi_full, start_sec=0.0, end_sec=8.0, max_sec=8.0, sr=SR)

    ref_prof = extract_acoustic_profile(y_jp, sr=SR, fmin=fmin, fmax=fmax)
    f0s_syn, _, _ = tf.extract_f0_track(y_vi, sr=SR)
    syn_vals = f0s_syn[f0s_syn > 0]
    syn_f0 = float(np.median(syn_vals)) if len(syn_vals) else 245.0

    base_cfg = tf.load_persona_dsp_preset("youkai" if is_youkai else "fairy")
    bounds = {
        "pitch_min": float(base_cfg.get("pitch_min", 0.58 if is_youkai else 0.86)),
        "pitch_max": float(base_cfg.get("pitch_max", 0.78 if is_youkai else 1.08)),
    }
    param_ranges = (
        {
            "target_f0": (135.0, 205.0, 12.0),
            "formant_shift": (0.80, 0.96, 0.03),
            "snap_alpha": (0.78, 0.94, 0.04),
            "voc_mix": (0.28, 0.46, 0.04),
            "comb_weight": (0.14, 0.28, 0.03),
        }
        if is_youkai
        else {
            "target_f0": (205.0, 265.0, 10.0),
            "formant_shift": (0.98, 1.14, 0.025),
            "snap_alpha": (0.76, 0.92, 0.04),
            "voc_mix": (0.26, 0.44, 0.04),
            "comb_weight": (0.12, 0.24, 0.03),
        }
    )

    with tempfile.TemporaryDirectory() as tmpd:
        tmp_wav = os.path.join(tmpd, "cand.wav")
        best_params = dict(base_cfg)
        baseline_score, baseline_prof, y_before = evaluate_params(
            y_vi, syn_f0, best_params, ref_prof, tmp_wav, bounds, fmin, fmax
        )
        best_score = baseline_score
        best_prof = baseline_prof

        # Seed target_f0 directly toward JP median F0 clamped inside intelligible safe bounds
        t_lo, t_hi, _ = param_ranges["target_f0"]
        jp_seeded = dict(best_params)
        jp_seeded["target_f0"] = float(np.clip(ref_prof["f0_median"], t_lo, t_hi))
        s_seed, p_seed, _ = evaluate_params(y_vi, syn_f0, jp_seeded, ref_prof, tmp_wav, bounds, fmin, fmax)
        if s_seed < best_score:
            best_score, best_prof, best_params = s_seed, p_seed, jp_seeded

        keys = list(param_ranges.keys())
        steps_used = 0
        for round_scale in (1.0, 0.5):
            improved = False
            for k in keys:
                if steps_used >= max(1, iters):
                    break
                lo, hi, delta = param_ranges[k]
                step = delta * round_scale
                for sign in (-1.0, 1.0):
                    if steps_used >= max(1, iters):
                        break
                    trial = dict(best_params)
                    cand_v = float(np.clip(trial[k] + sign * step, lo, hi))
                    if abs(cand_v - trial[k]) < 1e-4:
                        continue
                    trial[k] = cand_v
                    steps_used += 1
                    sc, pr, _ = evaluate_params(y_vi, syn_f0, trial, ref_prof, tmp_wav, bounds, fmin, fmax)
                    if sc < best_score - 1e-4:
                        best_score, best_prof, best_params = sc, pr, trial
                        improved = True
                        break
            if not improved or steps_used >= max(1, iters):
                break

        final_score, best_prof, y_after = evaluate_params(
            y_vi, syn_f0, best_params, ref_prof, tmp_wav, bounds, fmin, fmax
        )

        if out_ab:
            os.makedirs(os.path.dirname(os.path.abspath(out_ab)), exist_ok=True)
            gap = np.zeros(int(0.35 * SR), dtype=np.float32)
            # Peak-normalize JP clip gently so A/B listening volume stays comfortable
            y_jp_norm = y_jp.copy()
            rms_jp = float(np.sqrt(np.mean(y_jp_norm ** 2) + 1e-12))
            if rms_jp > 1e-5:
                y_jp_norm = np.clip(y_jp_norm * (0.14 / rms_jp), -0.89, 0.89).astype(np.float32)
            tf.write_mono_wav(out_ab, np.concatenate([y_jp_norm, gap, y_before, gap, y_after]), sr=SR)

    saved_path = ""
    if save_json:
        json_name = "youkai_dsp_preset.json" if is_youkai else "fairy_dsp_preset.json"
        saved_path = os.path.join(SCRIPT_DIR, json_name)
        export_obj = {
            "persona": "youkai" if is_youkai else "fairy",
            "target_f0": round(float(best_params["target_f0"]), 2),
            "pitch_min": bounds["pitch_min"],
            "pitch_max": bounds["pitch_max"],
            "snap_alpha": round(float(best_params["snap_alpha"]), 3),
            "voc_mix": round(float(best_params["voc_mix"]), 3),
            "formant_shift": round(float(best_params["formant_shift"]), 4),
            "comb_weight": round(float(best_params["comb_weight"]), 3),
            "unison_total_weight": round(float(best_params["unison_total_weight"]), 3),
            "detune_cents": round(float(best_params["detune_cents"]), 2),
            "ref_jp_source": os.path.basename(ref_jp_path),
            "distance_before": round(baseline_score, 4),
            "distance_after": round(final_score, 4),
        }
        if isinstance(best_params.get("eq_chain"), str):
            export_obj["eq_chain"] = best_params["eq_chain"]
        with open(saved_path, "w", encoding="utf-8") as f:
            json.dump(export_obj, f, ensure_ascii=False, indent=2)

    print(f"=== HIEU CHINH AM SAC ({'YOUKAI' if is_youkai else 'FAIRY'}) SO VOI MAU JP ===")
    print(f"{'Chi so':<18} | {'Mau JP':<10} | {'Truoc':<10} | {'Sau':<10}")
    print("-" * 58)
    print(f"{'Median F0 (Hz)':<18} | {ref_prof['f0_median']:<10.1f} | {baseline_prof['f0_median']:<10.1f} | {best_prof['f0_median']:<10.1f}")
    print(f"{'F0 IQR (Hz)':<18} | {ref_prof['f0_iqr']:<10.1f} | {baseline_prof['f0_iqr']:<10.1f} | {best_prof['f0_iqr']:<10.1f}")
    print(f"{'Centroid (Hz)':<18} | {ref_prof['centroid_hz']:<10.1f} | {baseline_prof['centroid_hz']:<10.1f} | {best_prof['centroid_hz']:<10.1f}")
    print(f"{'Brightness (dB)':<18} | {ref_prof['brightness_db']:<10.2f} | {baseline_prof['brightness_db']:<10.2f} | {best_prof['brightness_db']:<10.2f}")
    print(f"{'Khoang cach DSP':<18} | {'0.0000':<10} | {baseline_score:<10.4f} | {final_score:<10.4f}")
    if saved_path:
        print(f"DA LUU PRESET: {saved_path}")
    if out_ab:
        print(f"DA XUAT FILE SO SANH A/B: {out_ab}")

    return {
        "persona": "youkai" if is_youkai else "fairy",
        "ref_profile": ref_prof,
        "baseline_score": round(baseline_score, 4),
        "final_score": round(final_score, 4),
        "best_params": {k: v for k, v in best_params.items() if k != "eq_chain"},
        "saved_path": saved_path,
    }


def main():
    parser = argparse.ArgumentParser(description="Hieu chinh thong so DSP giong noi so voi mau tieng Nhat trong game ZZZ.")
    parser.add_argument("--ref-jp", required=True, help="Duong dan tep am thanh/video mau giong JP (WAV/MP3/MP4).")
    parser.add_argument("--sample-vi", default=os.path.join(SCRIPT_DIR, "ref_trucly_raw.wav"), help="Mau giong tho tieng Viet de do khoang cach am sac.")
    parser.add_argument("--persona", default="fairy", choices=["fairy", "youkai"], help="Nhan vat can hieu chinh (fairy|youkai).")
    parser.add_argument("--start", type=float, default=0.0, help="Thoi diem bat dau cat mau JP (giay).")
    parser.add_argument("--end", type=float, default=0.0, help="Thoi diem ket thuc cat mau JP (giay, 0 = het file).")
    parser.add_argument("--iters", type=int, default=12, help="So buoc toi uu toi da (mac dinh 12).")
    parser.add_argument("--save", action="store_true", help="Luu ket qua thanh JSON preset tu dong nap trong daemon.")
    parser.add_argument("--out-ab", default="", help="Xuat tep WAV noi [Mau JP | Hien tai | Da hieu chinh] de nghe doi chieu.")
    args = parser.parse_args()

    calibrate_against_jp(
        ref_jp_path=args.ref_jp,
        sample_vi_path=args.sample_vi,
        persona=args.persona,
        start_sec=args.start,
        end_sec=args.end,
        iters=args.iters,
        save_json=args.save,
        out_ab=args.out_ab,
    )


if __name__ == "__main__":
    main()
