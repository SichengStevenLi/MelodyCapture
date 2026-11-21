from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

from app.pipeline.notation import to_musicxml
from app.pipeline.notes import NoteEvent, detect_onsets, segment_notes
from app.pipeline.pitch import track_pitch
from app.pipeline.preprocess import preprocess
from app.pipeline.rhythm import QuantizedNote, estimate_tempo, quantize, refine_tempo


@dataclass
class Transcription:
    tempo_bpm: float
    notes: list[NoteEvent]
    quantized: list[QuantizedNote]
    musicxml: str


def transcribe(source: str | Path | BinaryIO) -> Transcription:
    y, sr = preprocess(source)
    track = track_pitch(y, sr)
    notes = segment_notes(track, detect_onsets(y, sr), sr)
    bpm = refine_tempo(notes, estimate_tempo(y, sr))
    quantized = quantize(notes, bpm)
    return Transcription(
        tempo_bpm=bpm,
        notes=notes,
        quantized=quantized,
        musicxml=to_musicxml(quantized, bpm),
    )
