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


def transcribe(source: str | Path | BinaryIO, engine="pyin", tempo_bpm=None, start_s=0.0) -> Transcription:
    from app.pipeline.preprocess import load_audio, normalize, SAMPLE_RATE
    if start_s:
        y, sr = normalize(load_audio(source)), SAMPLE_RATE
        y = y[int(start_s * sr):]
        if len(y) < sr / 2:
            raise ValueError("Start time leaves less than half a second of audio.")
    else:
        y, sr = preprocess(source)
    if engine == "piano":
        from app.pipeline.piano import detect_piano, prepare_piano
        from app.pipeline.notation import piano_musicxml
        notes = detect_piano(y, sr)
        if not notes:
            raise ValueError("No piano notes detected.")
        bpm = tempo_bpm or refine_tempo(notes, estimate_tempo(y, sr))
        quantized = prepare_piano(notes, bpm)
        return Transcription(bpm, notes, quantized, piano_musicxml(quantized, bpm))
    track = track_pitch(y, sr)
    notes = segment_notes(track, detect_onsets(y, sr), sr)
    bpm = tempo_bpm or refine_tempo(notes, estimate_tempo(y, sr))
    quantized = quantize(notes, bpm)
    return Transcription(
        tempo_bpm=bpm,
        notes=notes,
        quantized=quantized,
        musicxml=to_musicxml(quantized, bpm),
    )
