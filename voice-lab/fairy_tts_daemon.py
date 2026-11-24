"""
Persistent VieNeu-TTS worker daemon for Fairy III Desktop Overlay.
Keeps the Vietnamese reference model warm in RAM and synthesizes short
antigravity/Fairy utterances using the locked 2-layer android DSP chain.
Protocol (JSON Lines over stdin/stdout):
  -> {"id": 1, "text": "...", "out": "..."}
  <- {"ready": true}
  <- {"id": 1, "ok": true, "out": "...", "elapsedMs": 1240}
"""
import atexit
import contextlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

os.environ.setdefault("PYTHONUTF8", "1")
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

REAL_STDOUT = sys.stdout
if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8", errors="replace")
if hasattr(REAL_STDOUT, "reconfigure"):
    REAL_STDOUT.reconfigure(encoding="utf-8", errors="replace")

if os.name == "nt":
    _orig_subproc_run = subprocess.run
    _NO_WIN = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)

    def _hidden_run(*args, **kwargs):
        kwargs.setdefault("creationflags", _NO_WIN)
        return _orig_subproc_run(*args, **kwargs)

    subprocess.run = _hidden_run

import tune_fairy_jp as tf  # noqa: E402


def emit_json(payload: dict):
    REAL_STDOUT.write(json.dumps(payload, ensure_ascii=False) + "\n")
    REAL_STDOUT.flush()


def split_speech_clauses(raw: str, max_chars: int = 460, max_clauses: int = 3):
    text = re.sub(r"\bH\s*\.\s*D\s*\.\s*D\b", "HDD", str(raw or ""), flags=re.IGNORECASE)
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    parts = [p.strip(" -—–~") for p in re.split(r"(?<=[.!?])\s+|\n+", text)]
    clauses = []
    total_len = 0
    for part in parts:
        if not part or not re.search(r"[\wÀ-ỹ]", part, re.UNICODE):
            continue
        rem_budget = max_chars - total_len
        if len(clauses) >= max_clauses or rem_budget < 24:
            break
        clause_cap = min(220, max_chars)
        if len(part) > clause_cap or len(part) > rem_budget:
            subparts = [sp.strip() for sp in re.split(r"(?<=[,;:])\s+", part) if sp.strip()]
            buf = ""
            for sp in subparts:
                cur_rem = max_chars - total_len
                if len(clauses) >= max_clauses or cur_rem < 24:
                    buf = ""
                    break
                cur_limit = min(210, cur_rem)
                if len(sp) > cur_limit and not buf:
                    words = sp[:cur_limit].rsplit(" ", 1)[0].strip() or sp[:cur_limit].strip()
                    buf = words.rstrip(",;:-—– ")
                    break
                if buf and len(buf) + len(sp) + 1 > cur_limit and len(buf) >= min(95, cur_limit // 2):
                    clauses.append(tf.normalize_tts_pronunciation(buf))
                    total_len += len(buf) + 1
                    buf = sp
                    if len(clauses) >= max_clauses or (max_chars - total_len) < 24:
                        buf = ""
                        break
                elif len(buf) + len(sp) + 1 <= cur_limit:
                    buf = f"{buf} {sp}".strip() if buf else sp
                else:
                    break
            rem_after = max(0, max_chars - total_len)
            if buf and len(clauses) < max_clauses and rem_after >= 24:
                if len(buf) > rem_after - (0 if re.search(r"[.,!?;:]$", buf) else 1):
                    cap = max(12, rem_after - 1)
                    buf = (buf[:cap].rsplit(" ", 1)[0] or buf[:cap]).rstrip(",;:-—– ")
                if buf:
                    if not re.search(r"[.,!?;:]$", buf):
                        buf += "."
                    clauses.append(tf.normalize_tts_pronunciation(buf))
                    total_len += len(buf) + 1
            if len(clauses) >= max_clauses or total_len >= max_chars:
                break
            continue
        if not re.search(r"[.,!?;:]$", part):
            part += "."
        if clauses and total_len + len(part) + 1 > max_chars:
            break
        clauses.append(tf.normalize_tts_pronunciation(part))
        total_len += len(part) + 1
        if len(clauses) >= max_clauses or total_len >= max_chars:
            break
    return clauses


def main():
    ref_src = os.path.join(SCRIPT_DIR, "ref_trucly_raw.wav")
    if not os.path.isfile(ref_src):
        emit_json({"ready": False, "error": f"Missing reference WAV: {ref_src}"})
        return

    tmpd = tempfile.mkdtemp(prefix="fairy_tts_ref_")
    atexit.register(lambda: shutil.rmtree(tmpd, ignore_errors=True))

    hw_info = tf.configure_hardware_env()

    with contextlib.redirect_stdout(sys.stderr):
        # Start Seed-VC 44.1kHz + RMVPE worker first so GPU loads in parallel with VieNeu-TTS
        tf.warmup_seedvc_worker()
        y_src = tf.load_mono_f32(ref_src)
        tts, voice_id = tf.build_fairy_ref_tts(y_src, tmpd)
        try:
            tts.infer("Sẵn sàng.", voice=voice_id, temperature=0.72, top_k=25, silence_p=0.14, max_chars=120)
        except Exception:
            pass

    emit_json({
        "ready": True,
        "backend": getattr(tts, "backend", "auto"),
        "platform": sys.platform,
        "arch": hw_info.get("arch", ""),
        "threads": hw_info.get("threads", 0),
        "ffmpeg": tf.FFMPEG,
        "seedvcEnabled": not tf._SEEDVC_CLIENT.disabled,
    })

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            out_path = str(req.get("out") or "").strip()
            persona = "youkai" if str(req.get("persona") or "").strip().lower() == "youkai" else "fairy"
            req_max_chars = req.get("maxChars")
            req_max_clauses = req.get("maxClauses")
            max_chars = max(120, min(680, int(req_max_chars))) if isinstance(req_max_chars, (int, float)) else 460
            max_clauses = max(1, min(4, int(req_max_clauses))) if isinstance(req_max_clauses, (int, float)) else 3
            clauses = split_speech_clauses(str(req.get("text") or ""), max_chars=max_chars, max_clauses=max_clauses)
            if not out_path or not clauses:
                emit_json({"id": req_id, "ok": False, "error": "empty_text_or_out"})
                continue

            os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
            base_root, base_ext = os.path.splitext(out_path)
            t0 = time.perf_counter()
            total_chunks = len(clauses)
            chunk_paths = []
            all_seedvc = True
            is_youkai = persona == "youkai"
            voice = tf.resolve_persona_voice(tts, voice_id, persona=persona)
            temp = 0.82 if is_youkai else 0.72
            topk = 28 if is_youkai else 25
            for idx, clause in enumerate(clauses):
                chunk_out = out_path if total_chunks == 1 else f"{base_root}_c{idx}{base_ext or '.wav'}"
                tmp_out = f"{chunk_out}.tmp.wav"
                with contextlib.redirect_stdout(sys.stderr):
                    y_raw = tts.infer(clause, voice=voice, temperature=temp, top_k=topk, silence_p=0.14, max_chars=240)
                    y_seg = tf.trim_silence_taper(y_raw.astype(tf.np.float32), sr=tf.SR, pad_ms=45)
                    # Leave 120ms tail buffer so rubberband/vocoder/Seed-VC windows never truncate the final syllable
                    y_seg = tf.np.concatenate([y_seg, tf.np.zeros(int(0.120 * tf.SR), dtype=tf.np.float32)])
                    used_seedvc = bool(tf.render_with_locked_preset(y_seg, tmp_out, persona=persona, seedvc_wait_sec=45.0))
                if not used_seedvc:
                    all_seedvc = False
                os.replace(tmp_out, chunk_out)
                chunk_paths.append(chunk_out)
                emit_json({
                    "id": req_id,
                    "chunk": True,
                    "persona": persona,
                    "chunkIndex": idx,
                    "totalChunks": total_chunks,
                    "out": chunk_out,
                    "clause": clause,
                    "seedvc": used_seedvc,
                    "elapsedMs": int((time.perf_counter() - t0) * 1000),
                })

            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            emit_json({
                "id": req_id,
                "ok": True,
                "persona": persona,
                "out": chunk_paths[0],
                "chunks": chunk_paths,
                "clauses": clauses,
                "seedvc": all_seedvc,
                "elapsedMs": elapsed_ms,
            })
        except Exception as exc:
            emit_json({"id": req_id, "ok": False, "error": str(exc)})


if __name__ == "__main__":
    main()
