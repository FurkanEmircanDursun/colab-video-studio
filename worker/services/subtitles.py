"""Faster-Whisper word-timestamp transcription and ASS subtitle generation."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from worker.models import SubtitleStyle


@dataclass
class WordTiming:
    word: str
    start: float
    end: float


def _format_ass_time(seconds: float) -> str:
    safe = max(0.0, seconds)
    hours = int(safe // 3600)
    minutes = int((safe % 3600) // 60)
    secs = int(safe % 60)
    centis = int(round((safe - int(safe)) * 100))
    if centis == 100:
        centis = 0
        secs += 1
    if secs == 60:
        secs = 0
        minutes += 1
    if minutes == 60:
        minutes = 0
        hours += 1
    return f"{hours}:{minutes:02d}:{secs:02d}.{centis:02d}"


def _escape_ass_text(text: str) -> str:
    return text.replace("{", "(").replace("}", ")").replace("\n", " ").strip()


def build_ass_from_words(
    words: list[WordTiming],
    style: SubtitleStyle,
    width: int,
    height: int,
) -> str:
    """Build a complete ASS subtitle document from word-level timings."""
    if style == "none":
        return ""

    base_font = max(24, int(min(width, height) * (0.072 if style == "reels" else 0.052)))
    margin_v = int(height * (0.14 if style == "reels" else 0.07))

    if style == "reels":
        style_line = (
            f"Style: Default,Arial,{base_font},&H00FFFFFF,&H0000FFFF,&H00000000,&H64000000,"
            f"-1,0,0,0,100,100,0,0,1,4,2,2,40,40,{margin_v},1"
        )
        group_size = 3
    elif style == "youtube":
        style_line = (
            f"Style: Default,Arial,{base_font},&H00FFFFFF,&H0000FFFF,&H00000000,&HB4000000,"
            f"-1,0,0,0,100,100,0,0,3,2,0,2,60,60,{margin_v},1"
        )
        group_size = 7
    else:  # minimal
        style_line = (
            f"Style: Default,Arial,{base_font},&H00F2F2F2,&H00FFFFFF,&H00000000,&H00000000,"
            f"0,0,0,0,100,100,0,0,1,2,1,2,60,60,{margin_v},1"
        )
        group_size = 6

    lines = [
        "[Script Info]",
        "Title: Colab Video Studio Subtitles",
        "ScriptType: v4.00+",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, "
        "BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, "
        "BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        style_line,
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    cleaned = [
        WordTiming(word=_escape_ass_text(w.word), start=w.start, end=max(w.end, w.start + 0.08))
        for w in words
        if _escape_ass_text(w.word)
    ]

    for i in range(0, len(cleaned), group_size):
        group = cleaned[i : i + group_size]
        if style == "reels":
            for active_idx, active_word in enumerate(group):
                t_start = _format_ass_time(active_word.start)
                t_end = _format_ass_time(
                    group[active_idx + 1].start if active_idx + 1 < len(group) else active_word.end
                )
                tokens = []
                for idx, w in enumerate(group):
                    upper = w.word.upper()
                    if idx == active_idx:
                        tokens.append(r"{\c&H0000FFFF&\fscx110\fscy110}" + upper + r"{\r}")
                    else:
                        tokens.append(upper)
                lines.append(f"Dialogue: 0,{t_start},{t_end},Default,,0,0,0,,{' '.join(tokens)}")
        else:
            t_start = _format_ass_time(group[0].start)
            t_end = _format_ass_time(group[-1].end)
            text = " ".join(w.word for w in group)
            lines.append(f"Dialogue: 0,{t_start},{t_end},Default,,0,0,0,,{text}")

    return "\n".join(lines) + "\n"


def _detect_whisper_device() -> tuple[str, str]:
    try:
        import torch  # type: ignore

        if torch.cuda.is_available():
            return "cuda", "float16"
    except Exception:
        pass
    return "cpu", "int8"


def generate_ass_subtitles(
    audio_path: Path,
    output_ass_path: Path,
    style: SubtitleStyle,
    width: int,
    height: int,
    language: Optional[str] = None,
    mock_mode: bool = False,
) -> Optional[Path]:
    """Transcribe audio with Faster-Whisper and write an ASS subtitle file."""
    if style == "none":
        return None

    if mock_mode:
        words = [
            WordTiming("Colab", 0.0, 0.5),
            WordTiming("Video", 0.5, 1.0),
            WordTiming("Stüdyo", 1.0, 1.6),
            WordTiming("test", 1.6, 2.2),
            WordTiming("altyazısı", 2.2, 3.0),
        ]
    else:
        from faster_whisper import WhisperModel  # type: ignore

        device, compute_type = _detect_whisper_device()
        model = WhisperModel("large-v3-turbo", device=device, compute_type=compute_type)
        segments, _info = model.transcribe(
            str(audio_path),
            language=language or None,
            word_timestamps=True,
            vad_filter=True,
        )
        words = []
        for segment in segments:
            if segment.words:
                for w in segment.words:
                    words.append(WordTiming(word=w.word, start=float(w.start), end=float(w.end)))
            elif segment.text.strip():
                words.append(
                    WordTiming(word=segment.text.strip(), start=float(segment.start), end=float(segment.end))
                )

    content = build_ass_from_words(words, style=style, width=width, height=height)
    output_ass_path.parent.mkdir(parents=True, exist_ok=True)
    output_ass_path.write_text(content, encoding="utf-8")
    return output_ass_path
