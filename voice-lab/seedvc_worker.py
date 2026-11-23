"""
Persistent Seed-VC (44.1 kHz + RMVPE F0) GPU worker for Fairy III & Youkai.
Preloads the 44.1 kHz F0-conditioned DiT model + RMVPE + BigVGAN + Whisper once,
caches reference embeddings/F0 medians for 'fairy' and 'youkai', converts source WAVs
with full Vietnamese intonation preservation, and applies the locked V3 post-chain.

Usage:
  python seedvc_worker.py --daemon
  python seedvc_worker.py --batch-json jobs.json
"""
import argparse
import json
import os
import sys
import warnings
from types import SimpleNamespace

warnings.simplefilter("ignore")
os.environ.setdefault("PYTHONUTF8", "1")

VOICE_LAB_DIR = os.path.dirname(os.path.abspath(__file__))
SEEDVC_DIR = os.path.join(VOICE_LAB_DIR, "seed-vc")
REF_DIR = os.path.join(SEEDVC_DIR, "references")

os.environ["HF_HUB_CACHE"] = os.path.join(SEEDVC_DIR, "checkpoints", "hf_cache")

if VOICE_LAB_DIR not in sys.path:
    sys.path.insert(0, VOICE_LAB_DIR)
if SEEDVC_DIR not in sys.path:
    sys.path.insert(0, SEEDVC_DIR)

if os.name == "nt":
    import subprocess as _subproc
    _orig_run = _subproc.run
    _NO_WIN = getattr(_subproc, "CREATE_NO_WINDOW", 0x08000000)

    def _hidden_run(*args, **kwargs):
        kwargs.setdefault("creationflags", _NO_WIN)
        return _orig_run(*args, **kwargs)

    _subproc.run = _hidden_run

import librosa  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
import torchaudio  # noqa: E402
import tune_fairy_jp as tf  # noqa: E402


REAL_STDOUT = sys.stdout
if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8", errors="replace")
if hasattr(REAL_STDOUT, "reconfigure"):
    REAL_STDOUT.reconfigure(encoding="utf-8", errors="replace")


def emit_json(payload: dict):
    REAL_STDOUT.write(json.dumps(payload, ensure_ascii=False) + "\n")
    REAL_STDOUT.flush()


class SeedVcPersonaEngine:
    """In-memory Seed-VC 44.1 kHz + RMVPE converter with pre-cached Fairy & Youkai refs."""

    def __init__(self):
        os.chdir(SEEDVC_DIR)
        import inference as seed_inf  # noqa: E402

        self._seed_inf = seed_inf
        self.device = seed_inf.device
        self.fp16 = self.device.type == "cuda"
        args = SimpleNamespace(
            f0_condition=True,
            checkpoint=None,
            config=None,
            fp16=self.fp16,
        )
        (
            self.model,
            self.semantic_fn,
            self.f0_fn,
            self.vocoder_fn,
            self.campplus_model,
            self.mel_fn,
            mel_fn_args,
        ) = seed_inf.load_models(args)
        self.sr = 44100
        self.hop_length = 512
        self.max_context_window = (self.sr // self.hop_length) * 30
        self.overlap_frame_len = 16
        self.overlap_wave_len = self.overlap_frame_len * self.hop_length
        self._mel_sr = int(mel_fn_args.get("sampling_rate", 44100))

        self.refs = {}
        ref_files = {
            "fairy": (os.path.join(REF_DIR, "ref_fairy_jp_clean.wav"), 0),
            "youkai": (os.path.join(REF_DIR, "ref_youkai_jp_clean.wav"), -3),
        }
        for key, (path, shift) in ref_files.items():
            if os.path.isfile(path):
                self.refs[key] = self._cache_reference(path, shift)

    @torch.no_grad()
    def _cache_reference(self, ref_path: str, semi_tone_shift: int) -> dict:
        ref_audio = librosa.load(ref_path, sr=self.sr)[0]
        ref_audio = ref_audio[: int(self.sr * 6.5)]
        ref_t = torch.tensor(ref_audio).unsqueeze(0).float().to(self.device)
        ori_16k = torchaudio.functional.resample(ref_t, self.sr, 16000)
        s_ori = self.semantic_fn(ori_16k)
        mel2 = self.mel_fn(ref_t.float())
        target2_len = torch.LongTensor([mel2.size(2)]).to(mel2.device)

        feat2 = torchaudio.compliance.kaldi.fbank(
            ori_16k, num_mel_bins=80, dither=0, sample_frequency=16000
        )
        feat2 = feat2 - feat2.mean(dim=0, keepdim=True)
        style2 = self.campplus_model(feat2.unsqueeze(0))

        f0_ori = torch.from_numpy(self.f0_fn(ori_16k[0], thred=0.03)).to(self.device)[None]
        voiced_ori = f0_ori[f0_ori > 1]
        median_log_f0_ori = (
            torch.median(torch.log(voiced_ori + 1e-5))
            if voiced_ori.numel() > 0
            else torch.tensor(np.log(240.0), device=self.device)
        )
        prompt_cond, _, _, _, _ = self.model.length_regulator(
            s_ori, ylens=target2_len, n_quantizers=3, f0=f0_ori
        )
        return {
            "mel2": mel2,
            "style2": style2,
            "prompt_cond": prompt_cond,
            "median_log_f0_ori": median_log_f0_ori,
            "semi_tone_shift": semi_tone_shift,
        }

    @torch.no_grad()
    def convert_file(
        self,
        src_path: str,
        out_path: str,
        persona: str = "fairy",
        steps: int = 20,
        cfg_rate: float = 0.65,
        apply_post: bool = True,
    ):
        key = "youkai" if str(persona or "").strip().lower() == "youkai" else "fairy"
        ref = self.refs.get(key) or self.refs.get("fairy")
        if ref is None:
            raise RuntimeError(f"Missing Seed-VC reference WAV inside {REF_DIR}")

        source_audio = librosa.load(src_path, sr=self.sr)[0]
        src_t = torch.tensor(source_audio).unsqueeze(0).float().to(self.device)
        waves_16k = torchaudio.functional.resample(src_t, self.sr, 16000)

        if waves_16k.size(-1) <= 16000 * 30:
            s_alt = self.semantic_fn(waves_16k)
        else:
            overlap_s = 5
            chunks = []
            buf = None
            pos = 0
            while pos < waves_16k.size(-1):
                if buf is None:
                    ck = waves_16k[:, pos : pos + 16000 * 30]
                else:
                    ck = torch.cat([buf, waves_16k[:, pos : pos + 16000 * (30 - overlap_s)]], dim=-1)
                sa = self.semantic_fn(ck)
                chunks.append(sa if pos == 0 else sa[:, 50 * overlap_s :])
                buf = ck[:, -16000 * overlap_s :]
                pos += 30 * 16000 if pos == 0 else ck.size(-1) - 16000 * overlap_s
            s_alt = torch.cat(chunks, dim=1)

        mel = self.mel_fn(src_t.float())
        target_len = torch.LongTensor([int(mel.size(2))]).to(mel.device)

        f0_alt = torch.from_numpy(self.f0_fn(waves_16k[0], thred=0.03)).to(self.device)[None]
        voiced_alt = f0_alt[f0_alt > 1]
        log_f0_alt = torch.log(f0_alt + 1e-5)
        shifted_log_f0 = log_f0_alt.clone()
        if voiced_alt.numel() > 0:
            med_alt = torch.median(torch.log(voiced_alt + 1e-5))
            shifted_log_f0[f0_alt > 1] = log_f0_alt[f0_alt > 1] - med_alt + ref["median_log_f0_ori"]
        shifted_f0 = torch.exp(shifted_log_f0)
        shift_semi = ref["semi_tone_shift"]
        if shift_semi != 0:
            shifted_f0[f0_alt > 1] = self._seed_inf.adjust_f0_semitones(shifted_f0[f0_alt > 1], shift_semi)

        cond, _, _, _, _ = self.model.length_regulator(
            s_alt, ylens=target_len, n_quantizers=3, f0=shifted_f0
        )

        mel2 = ref["mel2"]
        style2 = ref["style2"]
        prompt_cond = ref["prompt_cond"]
        max_src_win = max(64, self.max_context_window - mel2.size(2))

        processed = 0
        wave_chunks = []
        prev_chunk = None
        while processed < cond.size(1):
            ck_cond = cond[:, processed : processed + max_src_win]
            is_last = processed + max_src_win >= cond.size(1)
            cat_cond = torch.cat([prompt_cond, ck_cond], dim=1)
            with torch.autocast(device_type=self.device.type, dtype=torch.float16 if self.fp16 else torch.float32):
                vc_target = self.model.cfm.inference(
                    cat_cond,
                    torch.LongTensor([cat_cond.size(1)]).to(mel2.device),
                    mel2,
                    style2,
                    None,
                    int(steps),
                    inference_cfg_rate=float(cfg_rate),
                )
                vc_target = vc_target[:, :, mel2.size(-1) :]
            vc_wave = self.vocoder_fn(vc_target.float()).squeeze()
            if vc_wave.ndim == 1:
                vc_wave = vc_wave[None, :]
            if processed == 0:
                if is_last:
                    wave_chunks.append(vc_wave[0].cpu().numpy())
                    break
                wave_chunks.append(vc_wave[0, : -self.overlap_wave_len].cpu().numpy())
                prev_chunk = vc_wave[0, -self.overlap_wave_len :]
                processed += vc_target.size(2) - self.overlap_frame_len
            elif is_last:
                out_w = self._seed_inf.crossfade(prev_chunk.cpu().numpy(), vc_wave[0].cpu().numpy(), self.overlap_wave_len)
                wave_chunks.append(out_w)
                break
            else:
                out_w = self._seed_inf.crossfade(
                    prev_chunk.cpu().numpy(),
                    vc_wave[0, : -self.overlap_wave_len].cpu().numpy(),
                    self.overlap_wave_len,
                )
                wave_chunks.append(out_w)
                prev_chunk = vc_wave[0, -self.overlap_wave_len :]
                processed += vc_target.size(2) - self.overlap_frame_len

        vc_44 = torch.tensor(np.concatenate(wave_chunks))[None, :].float()
        vc_48 = torchaudio.functional.resample(vc_44, self.sr, tf.SR).squeeze(0).numpy().astype(np.float32)

        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        if apply_post:
            tf.apply_v3_post_chain(vc_48, out_path, persona=key, sr=tf.SR)
        else:
            tf.write_mono_wav(out_path, vc_48, sr=tf.SR)


def run_daemon(engine: SeedVcPersonaEngine):
    emit_json({"ready": True, "personas": sorted(engine.refs.keys()), "device": str(engine.device)})
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            src = str(req.get("src") or "").strip()
            out = str(req.get("out") or "").strip()
            persona = str(req.get("persona") or "fairy").strip().lower()
            steps = int(req.get("steps") or 20)
            cfg_rate = float(req.get("cfg_rate") or 0.65)
            apply_post = bool(req.get("apply_post", True))
            if not src or not out:
                emit_json({"id": req_id, "ok": False, "error": "missing_src_or_out"})
                continue
            engine.convert_file(src, out, persona=persona, steps=steps, cfg_rate=cfg_rate, apply_post=apply_post)
            emit_json({"id": req_id, "ok": True, "out": out, "persona": persona})
        except Exception as exc:
            emit_json({"id": req_id, "ok": False, "error": str(exc)})


def main():
    parser = argparse.ArgumentParser(description="Seed-VC 44.1kHz + RMVPE worker for Fairy/Youkai")
    parser.add_argument("--daemon", action="store_true", help="Run JSONL stdio server")
    parser.add_argument("--batch-json", default="", help="Run a batch list of conversions from JSON file")
    args = parser.parse_args()

    engine = SeedVcPersonaEngine()
    if args.batch_json:
        with open(args.batch_json, "r", encoding="utf-8") as f:
            jobs = json.load(f)
        for job in jobs:
            engine.convert_file(
                src_path=job["src"],
                out_path=job["out"],
                persona=job.get("persona", "fairy"),
                steps=int(job.get("steps", 20)),
                cfg_rate=float(job.get("cfg_rate", 0.65)),
                apply_post=bool(job.get("apply_post", True)),
            )
            print(f"BATCH_OK {os.path.basename(job['out'])} ({job.get('persona', 'fairy')})", flush=True)
        return

    if args.daemon:
        run_daemon(engine)


if __name__ == "__main__":
    main()
