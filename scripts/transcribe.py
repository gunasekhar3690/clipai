import json
import os
import sys
import subprocess
from pathlib import Path

def extract_youtube_id(url: str) -> str | None:
    import re
    for pat in [
        r"(?:youtube\.com/watch\?v=|youtube\.com/watch\?.*&v=)([a-zA-Z0-9_-]{11})",
        r"youtu\.be/([a-zA-Z0-9_-]{11})",
        r"youtube\.com/shorts/([a-zA-Z0-9_-]{11})",
        r"youtube\.com/embed/([a-zA-Z0-9_-]{11})",
    ]:
        m = re.search(pat, url or "")
        if m:
            return m.group(1)
    return None


def try_youtube_transcript_api(video_id: str, lang: str):
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
        api = YouTubeTranscriptApi()
        langs = ["en", "en-US", "en-GB"] if lang in ("auto", "en") else [lang, "en"]
        fetched = api.fetch(video_id, languages=langs)
        words = []
        segments = []
        for idx, item in enumerate(fetched):
            text = (getattr(item, "text", None) or item.get("text", "")).replace("\n", " ").strip()
            start = float(getattr(item, "start", None) if hasattr(item, "start") else item.get("start", 0.0))
            dur = float(getattr(item, "duration", None) if hasattr(item, "duration") else item.get("duration", 1.5))
            if not text:
                continue
            tokens = [t for t in text.split() if t]
            if not tokens:
                continue
            step = dur / len(tokens)
            seg_words = []
            for j, tok in enumerate(tokens):
                ws = round(start + j * step, 3)
                we = round(start + (j + 1) * step, 3)
                w_obj = {
                    "id": f"w-{len(words) + 1}",
                    "word": tok,
                    "start": ws,
                    "end": we,
                    "confidence": 0.95,
                    "speaker": "Speaker 1",
                }
                words.append(w_obj)
                seg_words.append(w_obj)
            segments.append({
                "id": f"seg-{idx + 1}",
                "start": round(start, 3),
                "end": round(start + dur, 3),
                "text": text,
                "speaker": "Speaker 1",
                "words": seg_words,
            })
        if words:
            return {
                "source": "youtube_transcript_api",
                "language": lang if lang != "auto" else "en",
                "segments": segments,
                "words": words,
            }
    except Exception:
        return None
    return None


def download_youtube_audio(url: str, out_dir: Path, ffmpeg_bin: str) -> tuple[str | None, float | None, str | None]:
    try:
        import yt_dlp
        out_dir.mkdir(parents=True, exist_ok=True)
        out_tpl = str(out_dir / "yt_audio_%(id)s.%(ext)s")
        ydl_opts = {
            "format": "bestaudio/best",
            "outtmpl": out_tpl,
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "ffmpeg_location": str(Path(ffmpeg_bin).parent) if ffmpeg_bin and os.path.exists(ffmpeg_bin) else None,
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            filename = ydl.prepare_filename(info)
            duration = float(info.get("duration") or 0) or None
            title = info.get("title")
            return filename, duration, title
    except Exception as exc:
        print(f"yt_dlp error: {exc}", file=sys.stderr)
        return None, None, None


def extract_wav_16k(input_media: str, wav_out: str, ffmpeg_bin: str, max_seconds: int | None = None) -> bool:
    cmd = [ffmpeg_bin, "-y"]
    if max_seconds:
        cmd.extend(["-t", str(max_seconds)])
    cmd.extend([
        "-i",
        input_media,
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        wav_out,
    ])
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return proc.returncode == 0 and os.path.exists(wav_out)


def run_openai_whisper(audio_path: str, language: str, ffmpeg_bin: str, model_size: str = "tiny"):
    import whisper
    if ffmpeg_bin and os.path.exists(ffmpeg_bin):
        os.environ["PATH"] = str(Path(ffmpeg_bin).parent) + os.pathsep + os.environ.get("PATH", "")
    cache_dir = Path.home() / ".cache" / "whisper"
    if model_size != "tiny" and not (cache_dir / f"{model_size}.pt").exists() and (cache_dir / "tiny.pt").exists():
        model_size = "tiny"
    model = whisper.load_model(model_size)
    kwargs = {"word_timestamps": True, "fp16": False}
    if language != "auto":
        kwargs["language"] = language
    res = model.transcribe(audio_path, **kwargs)
    words = []
    segments = []
    for idx, seg in enumerate(res.get("segments", [])):
        seg_words = []
        for w in seg.get("words") or []:
            txt = (w.get("word") or "").strip()
            if not txt:
                continue
            w_obj = {
                "id": f"w-{len(words) + 1}",
                "word": txt,
                "start": round(float(w.get("start", 0.0)), 3),
                "end": round(float(w.get("end", 0.0)), 3),
                "confidence": round(float(w.get("probability", 0.92) or 0.92), 3),
                "speaker": "Speaker 1",
            }
            words.append(w_obj)
            seg_words.append(w_obj)
        text_clean = (seg.get("text") or "").strip()
        if text_clean and seg_words:
            segments.append({
                "id": f"seg-{idx + 1}",
                "start": round(float(seg.get("start", 0.0)), 3),
                "end": round(float(seg.get("end", 0.0)), 3),
                "text": text_clean,
                "speaker": "Speaker 1",
                "words": seg_words,
            })
    return {
        "source": "openai_whisper_local",
        "language": res.get("language") or ("en" if language == "auto" else language),
        "segments": segments,
        "words": words,
    }


def _is_faster_whisper_cached(model_size: str) -> bool:
    hf_hub = Path.home() / ".cache" / "huggingface" / "hub"
    repo_dir = hf_hub / f"models--Systran--faster-whisper-{model_size}"
    if not repo_dir.exists():
        return False
    snapshots = repo_dir / "snapshots"
    return snapshots.exists() and any(snapshots.iterdir())


def _collect_faster_whisper_output(segments_gen):
    words = []
    segments = []
    for idx, seg in enumerate(segments_gen):
        seg_words = []
        if seg.words:
            for w in seg.words:
                txt = (w.word or "").strip()
                if not txt:
                    continue
                w_obj = {
                    "id": f"w-{len(words) + 1}",
                    "word": txt,
                    "start": round(float(w.start), 3),
                    "end": round(float(w.end), 3),
                    "confidence": round(float(getattr(w, "probability", 0.92) or 0.92), 3),
                    "speaker": "Speaker 1",
                }
                words.append(w_obj)
                seg_words.append(w_obj)
        else:
            tokens = (seg.text or "").strip().split()
            dur = max(0.2, float(seg.end) - float(seg.start))
            step = dur / max(1, len(tokens))
            for j, tok in enumerate(tokens):
                w_obj = {
                    "id": f"w-{len(words) + 1}",
                    "word": tok,
                    "start": round(float(seg.start) + j * step, 3),
                    "end": round(float(seg.start) + (j + 1) * step, 3),
                    "confidence": 0.9,
                    "speaker": "Speaker 1",
                }
                words.append(w_obj)
                seg_words.append(w_obj)

        text_clean = (seg.text or "").strip()
        if text_clean and seg_words:
            segments.append({
                "id": f"seg-{idx + 1}",
                "start": round(float(seg.start), 3),
                "end": round(float(seg.end), 3),
                "text": text_clean,
                "speaker": "Speaker 1",
                "words": seg_words,
            })
    return segments, words


def transcribe_local_audio_entry(audio_path: str, language: str, ffmpeg_bin: str, model_size: str = "tiny"):
    try:
        return run_faster_whisper(audio_path, language, ffmpeg_bin, model_size=model_size)
    except Exception:
        return run_openai_whisper(audio_path, language, ffmpeg_bin, model_size=model_size)


def run_faster_whisper(audio_path: str, language: str, ffmpeg_bin: str, model_size: str = "tiny"):
    try:
        from faster_whisper import WhisperModel
        if model_size != "tiny" and not _is_faster_whisper_cached(model_size) and _is_faster_whisper_cached("tiny"):
            model_size = "tiny"
        cpu_threads = min(12, max(4, os.cpu_count() or 4))
        model = WhisperModel(
            model_size,
            device="cpu",
            compute_type="int8",
            cpu_threads=cpu_threads,
            local_files_only=_is_faster_whisper_cached(model_size),
        )
        lang_arg = None if language == "auto" else language
        segments_gen, info = model.transcribe(
            audio_path,
            language=lang_arg,
            word_timestamps=True,
            beam_size=1,
            condition_on_previous_text=False,
            vad_filter=True,
            vad_parameters={"threshold": 0.35, "min_silence_duration_ms": 600},
        )
        segments, words = _collect_faster_whisper_output(segments_gen)

        # If Silero VAD filtered out singing or low-SNR vocals on a longer clip,
        # retry once with vad_filter=False using the already-loaded model.
        audio_dur = float(getattr(info, "duration", 0) or 0)
        if audio_dur >= 25 and len(words) < max(20, int(audio_dur / 4)):
            segments_gen, info = model.transcribe(
                audio_path,
                language=lang_arg,
                word_timestamps=True,
                beam_size=1,
                condition_on_previous_text=False,
                vad_filter=False,
            )
            segments_full, words_full = _collect_faster_whisper_output(segments_gen)
            if len(words_full) > len(words):
                segments, words = segments_full, words_full

        return {
            "source": "faster_whisper",
            "language": getattr(info, "language", None) or ("en" if language == "auto" else language),
            "duration": round(float(getattr(info, "duration", 0) or 0), 3),
            "segments": segments,
            "words": words,
        }
    except Exception:
        return run_openai_whisper(audio_path, language, ffmpeg_bin, model_size=model_size)


def main():
    payload = json.loads(sys.stdin.read())
    source = payload.get("source", "")
    language = payload.get("language", "auto")
    ffmpeg_bin = payload.get("ffmpegPath", "ffmpeg")
    work_dir = Path(payload.get("workDir", ".clipforge-data/audio"))
    model_size = payload.get("modelSize", "tiny")

    yt_id = extract_youtube_id(source)

    # 1. Try YouTube official timedtext API first when source is YouTube
    if yt_id:
        yt_res = try_youtube_transcript_api(yt_id, language)
        if yt_res and yt_res.get("words"):
            print(json.dumps(yt_res))
            return

    # 2. Obtain local audio file (either from uploaded/local media or yt_dlp download)
    media_input = source
    yt_duration = None
    yt_title = None
    temp_files = []

    is_remote_direct = not yt_id and (source.startswith("http://") or source.startswith("https://"))

    if yt_id:
        dl_path, yt_duration, yt_title = download_youtube_audio(source, work_dir, ffmpeg_bin)
        if dl_path and os.path.exists(dl_path):
            media_input = dl_path
            temp_files.append(dl_path)

    if not is_remote_direct and (not media_input or not os.path.exists(media_input)):
        print(json.dumps({"error": "No local audio/media available for Whisper", "segments": [], "words": []}))
        return

    work_dir.mkdir(parents=True, exist_ok=True)
    wav_path = str(work_dir / f"pcm_{os.getpid()}.wav")
    temp_files.append(wav_path)

    try:
        # Cap direct remote HTTP audio extraction to first 15 minutes for fast local Whisper processing
        if not extract_wav_16k(media_input, wav_path, ffmpeg_bin, max_seconds=900 if is_remote_direct else None):
            print(json.dumps({"error": "FFmpeg audio extraction failed", "segments": [], "words": []}))
            return

        result = transcribe_local_audio_entry(wav_path, language, ffmpeg_bin, model_size=model_size)
        if yt_duration and not result.get("duration"):
            result["duration"] = yt_duration
        if yt_title:
            result["title"] = yt_title
        print(json.dumps(result))
    finally:
        for tf in temp_files:
            try:
                if tf and os.path.exists(tf):
                    os.remove(tf)
            except Exception:
                pass


if __name__ == "__main__":
    main()
