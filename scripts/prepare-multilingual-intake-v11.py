#!/usr/bin/env python3
"""Recover multilingual draft; retain source-language transcript separately.
No publication, no fabricated approval. English for non-English audio is translation.
"""
import json
import re
import wave
import numpy as np
from faster_whisper import WhisperModel
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("intake", Path(__file__).with_name("prepare-intake-v11-draft.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

def collect(segments, duration, key):
    cues = []
    for seg in segments:
        text = re.sub(r"\s+", " ", seg.text).strip()
        start = max(0.0, round(float(seg.start), 3))
        end = min(duration, round(float(seg.end), 3))
        if text and end-start >= 0.2:
            cues.append({"start": start, "end": end, key: text})
    if not cues:
        raise ValueError("No usable timed speech; source review required")
    if any(a["start"] > b["start"] for a,b in zip(cues,cues[1:])):
        raise ValueError("Unsorted cues")
    return cues

def main():
    duration = base.check_video()
    with wave.open(str(base.SOURCE), "rb") as wav:
        assert wav.getframerate()==16000 and wav.getnchannels()==1 and wav.getsampwidth()==2
        pcm = np.frombuffer(wav.readframes(wav.getnframes()), dtype=np.int16).astype(np.float32)/32768.0
    model = WhisperModel("medium", device="cpu", compute_type="int8", cpu_threads=4)
    opts = dict(beam_size=5, vad_filter=True, condition_on_previous_text=True, no_speech_threshold=0.55)
    segments, info = model.transcribe(pcm, task="transcribe", **opts)
    lang = info.language
    source = collect(segments, duration, "text")
    root = base.CAPTION.parent
    (root/"source-transcript.json").write_text(json.dumps({"language":lang,"languageProbability":info.language_probability,"duration":duration,"cues":source},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"Source language: {lang}; {len(source)} timed original cues",flush=True)
    if lang=="en":
        transcript = [{"start":c["start"],"end":c["end"],"en":c["text"]} for c in source]
    else:
        segs, _ = model.transcribe(pcm, task="translate", language=lang, **opts)
        transcript = collect(segs,duration,"en")
    # Keep both independently timed transcripts for audio/meaning comparison.
    # Do not assert one-to-one equivalence or that translated English was spoken.
    del model
    vi = base.translate_lines([c["en"] for c in transcript])
    cues = [{**c,"vi":v} for c,v in zip(transcript,vi)]
    base.CAPTION.write_text(json.dumps({
        "movieId":base.SLUG,"duration":round(duration,3),
        "status":"machine_transcript_bilingual_unreviewed",
        "sourceLanguage":lang,"englishMode":"transcribed" if lang=="en" else "translated_from_source_audio",
        "source":"Whisper medium source transcription and, for non-English audio, English speech translation; Marian EN-VI draft. Source-language transcript retained separately. Full contextual and source-audio review required.",
        "translationReview":{"stage":"draft","checkedCueCount":0,"audioVerified":False,"unresolvedCueNumbers":[],"reviewedBy":"","reviewedAt":""},
        "cues":cues
    },ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f"Generated {len(cues)} draft EN/VI cues; publication remains blocked pending review.",flush=True)

if __name__=="__main__":
    main()
