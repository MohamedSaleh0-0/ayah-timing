from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def location_word_position(word: object) -> int | None:
    parts = str(getattr(word, "location", "") or "").split(":")
    try:
        return int(parts[-1]) if len(parts) >= 3 else None
    except ValueError:
        return None


def aligned_word_span(word: object, fallback_position: int, sub_segment_number: int) -> dict:
    return {
        "startMs": round(float(word.start) * 1000),
        "endMs": round(float(word.end) * 1000),
        "quranWordPosition": location_word_position(word) or fallback_position + 1,
        "isRepetition": bool(getattr(word, "is_repetition", False)),
        "subSegmentNumber": sub_segment_number,
        "word": str(getattr(word, "word", "") or ""),
        "phonemes": list(getattr(word, "phonemes", None) or []),
    }


def ayah_occurrence_groups(segment: object) -> list[dict]:
    sub_segments = list(getattr(segment, "sub_segments", None) or [])
    if not sub_segments:
        words = list(getattr(segment, "words", None) or [])
        spans = [
            aligned_word_span(word, index, 1)
            for index, word in enumerate(words)
            if getattr(word, "start", None) is not None and getattr(word, "end", None) is not None
        ]
        return [{
            "startMs": round(float(segment.start_time) * 1000),
            "endMs": round(float(segment.end_time) * 1000),
            "alignedWordSpans": spans,
            "subSegmentNumbers": [],
            "isRepetition": any(span["isRepetition"] for span in spans),
        }]

    groups = []
    current = None
    maximum_word_position = None
    previous_was_repetition = False
    for sub_segment in sub_segments:
        sub_number = int(getattr(sub_segment, "sub_segment_number", len(groups) + 1))
        words = list(getattr(sub_segment, "words", None) or [])
        spans = [
            aligned_word_span(word, index, sub_number)
            for index, word in enumerate(words)
            if getattr(word, "start", None) is not None and getattr(word, "end", None) is not None
        ]
        positions = [span["quranWordPosition"] for span in spans]
        first_position = positions[0] if positions else None
        is_repetition = bool(
            getattr(sub_segment, "is_repetition", False)
            or any(span["isRepetition"] for span in spans)
        )
        starts_new_occurrence = current is not None and (
            (first_position is not None and maximum_word_position is not None and first_position <= maximum_word_position)
            or (is_repetition and not previous_was_repetition)
        )
        if starts_new_occurrence:
            groups.append(current)
            current = None
            maximum_word_position = None

        start_ms = round(float(getattr(sub_segment, "start_time", segment.start_time)) * 1000)
        end_ms = round(float(getattr(sub_segment, "end_time", segment.end_time)) * 1000)
        if current is None:
            current = {
                "startMs": start_ms,
                "endMs": end_ms,
                "alignedWordSpans": [],
                "subSegmentNumbers": [],
                "isRepetition": is_repetition,
            }
        current["startMs"] = min(current["startMs"], start_ms)
        current["endMs"] = max(current["endMs"], end_ms)
        current["alignedWordSpans"].extend(spans)
        current["subSegmentNumbers"].append(sub_number)
        current["isRepetition"] = current["isRepetition"] or is_repetition
        if positions:
            maximum_word_position = max(maximum_word_position or 0, *positions)
        previous_was_repetition = is_repetition

    if current is not None:
        groups.append(current)
    return groups


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--audio", required=True)
    parser.add_argument("--vendor-dir", required=True, type=Path)
    parser.add_argument("--model-dir", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--decode-audio-bytes", action="store_true")
    args = parser.parse_args()

    model_dir = args.model_dir.resolve()
    output_dir = args.output_dir.resolve()
    native_dir = output_dir / "native"
    output_dir.mkdir(parents=True, exist_ok=True)
    native_dir.mkdir(parents=True, exist_ok=True)
    os.environ["QC_WORD_TIMING_MODEL_DIR"] = str(model_dir)
    os.environ["ONNX_NUM_THREADS"] = "4"
    os.environ["PYTHONUTF8"] = "1"
    sys.path.insert(0, str(args.vendor_dir.resolve()))
    import config

    config.DEFAULT_TOKENS_PATH = str(model_dir / "tokens.txt")
    config.DEFAULT_OUTPUT_DIR = str(native_dir)
    from src import AudioPipeline

    zipformer = model_dir / "zipformer_p_arabic_v3.int8.onnx"
    vad = model_dir / "silero_vad_half.onnx"
    if not zipformer.is_file() or not vad.is_file():
        raise FileNotFoundError("The pinned Zipformer or VAD model asset is missing.")
    model_hash = file_sha256(zipformer)
    pipeline = AudioPipeline()
    started = time.perf_counter()
    pipeline.initialize(num_threads=4)
    print("initializedSeconds=" + str(round(time.perf_counter() - started, 2)), flush=True)

    audio = Path(args.audio).resolve()
    if not audio.is_file():
        parser.error("Audio file does not exist: " + str(audio))
    print(json.dumps({"event": "start", "audio": audio.name}, ensure_ascii=False), flush=True)
    audio_started = time.perf_counter()
    pipeline_options = {
        "output_dir": str(native_dir),
        "export_json_files": True,
        "enable_mfa": False,
        "qiraat": "hafs",
    }
    if args.decode_audio_bytes:
        # Windows miniaudio's filename decoder can fail on non-ASCII paths.
        from src.audio import AudioDecoder

        pcm = AudioDecoder.decode_bytes(audio.read_bytes())
        result = pipeline.process_pcm(pcm, **pipeline_options)
    else:
        result = pipeline.process_audio_file(str(audio), **pipeline_options)
    elapsed = time.perf_counter() - audio_started
    matches = []
    for segment in result.segments:
        reference = str(segment.matched_ref or "")
        reference_match = re.match(r"^(\d+):(\d+)(?::|$)", reference)
        verse_key = (
            reference_match.group(1) + ":" + reference_match.group(2)
            if reference_match
            else str(segment.surah_number) + ":" + str(segment.ayah)
        )
        for occurrence_number, occurrence in enumerate(ayah_occurrence_groups(segment), start=1):
            aligned_word_spans = occurrence["alignedWordSpans"]
            matches.append({
                "verseKey": verse_key,
                "startMs": occurrence["startMs"],
                "endMs": occurrence["endMs"],
                "confidence": None,
                "needsConfirmation": False,
                "isRepetition": occurrence_number > 1 or occurrence["isRepetition"],
                "evidence": {
                    "occurrenceNumberWithinAyah": occurrence_number,
                    "subSegmentNumbers": occurrence["subSegmentNumbers"],
                    "wordCount": len(aligned_word_spans),
                    "wordOccurrenceCount": len(aligned_word_spans),
                    "repeatedWordOccurrenceCount": sum(1 for span in aligned_word_spans if span["isRepetition"]),
                    "source": "QuranReciteToText full pipeline",
                    "alignedWordSpans": aligned_word_spans,
                    "timingSource": "QuranReciteToText aligned QuranWord start/end",
                },
            })
    matches.sort(key=lambda match: match["startMs"])
    mapping = {
        "matches": matches,
        "skippedAyat": [],
        "reviewItems": [],
        "summary": {
            "status": "completed",
            "mappedAyat": len(matches),
            "confidenceIsCalibrated": False,
        },
    }
    output = {
        "source": {"media": str(audio), "durationMs": round(result.audio_duration_seconds * 1000)},
        "recognizer": "Quran-Lab/zipformer_p-arabic-v3",
        "experimentLabel": "QuranReciteToText full pipeline (Zipformer v3 + VAD + phoneme alignment + Quran matching)",
        "implementation": {
            "wordTiming": "QuranReciteToText Zipformer CTC Viterbi + acoustic hybrid",
            "ayahMatcher": "QuranReciteToText phoneme QuranWordMatcher",
        },
        "model": {
            "repo": "Quran-Lab/zipformer_p-arabic-v3",
            "revision": "b52d5d9146e88dadf913342a99ec8d1187329ef5",
            "weightSha256": model_hash,
            "weightBytes": zipformer.stat().st_size,
            "vadSha256": file_sha256(vad),
        },
        "runtime": {
            "seconds": round(elapsed, 3),
            "realTimeFactor": round(result.audio_duration_seconds / elapsed, 3) if elapsed else None,
        },
        "recognizedWordCount": sum(len(segment.words or []) for segment in result.segments),
        "recognizedPhonemeCount": len(result.raw_phonemes),
        "timingSummary": {
            "totalAyat": len(matches),
            "vadPauseCount": len(result.pause_intervals),
            "speechRecoveryEvents": len(result.recovery_events),
        },
        "nativeArtifacts": [
            "output.json",
            "raw_transcription.json",
            "recovered_speech.json",
            "ctc_aligned_phonemes.json",
            "qurancaption_segments.json",
        ],
        "quranCorpus": {"ayahCount": 6236},
        "mapping": mapping,
    }
    (output_dir / "mapping.json").write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "event": "done",
        "audio": audio.name,
        "seconds": round(elapsed, 2),
        "speedX": output["runtime"]["realTimeFactor"],
        "mappedAyat": len(matches),
    }, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
