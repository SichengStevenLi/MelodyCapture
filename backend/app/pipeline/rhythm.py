from dataclasses import dataclass

import librosa
import numpy as np

from app.pipeline.notes import NoteEvent, midi_to_name
from app.pipeline.pitch import HOP_LENGTH

GRID_QUARTERS = 0.25
# Shorter gaps are articulation (staccato, decaying notes), not rests.
MIN_REST_QUARTERS = 0.75
# sixteenth, eighth, dotted eighth, quarter, dotted quarter, half, dotted half, whole
STANDARD_LENGTHS = (0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0)
MIN_BPM = 60.0
MAX_BPM = 180.0
DEFAULT_BPM = 120.0
REFINE_RANGE = 0.03
REFINE_STEP_BPM = 0.25


@dataclass
class QuantizedNote:
    midi: int | None
    start_quarters: float
    quarter_length: float

    @property
    def is_rest(self) -> bool:
        return self.midi is None

    @property
    def name(self) -> str:
        return "rest" if self.midi is None else midi_to_name(self.midi)


def estimate_tempo(y: np.ndarray, sr: int, hop_length: int = HOP_LENGTH) -> float:
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop_length)
    bpm = float(librosa.feature.tempo(onset_envelope=onset_env, sr=sr, hop_length=hop_length)[0])
    if not np.isfinite(bpm) or bpm <= 0:
        return DEFAULT_BPM
    while bpm < MIN_BPM:
        bpm *= 2
    while bpm > MAX_BPM:
        bpm /= 2
    return bpm


def _fit_grid(onsets_s: np.ndarray, bpm: float) -> tuple[float, float]:
    """Best sixteenth-grid alignment for these onsets: (mean error in grid steps, grid offset in s).

    The offset is the circular mean of every onset's phase on the grid, so a single
    late or early onset can't shift the whole grid.
    """
    step_s = 60.0 / bpm * GRID_QUARTERS
    phases = 2 * np.pi * onsets_s / step_s
    offset_s = float(np.angle(np.mean(np.exp(1j * phases))) / (2 * np.pi) * step_s)
    positions = (onsets_s - offset_s) / step_s
    return float(np.mean(np.abs(positions - np.round(positions)))), offset_s


def refine_tempo(notes: list[NoteEvent], bpm: float) -> float:
    """Nudge bpm (within +/-3%) so note onsets line up best with the sixteenth grid."""
    if len(notes) < 3:
        return bpm
    onsets = np.array([n.onset_s for n in notes])
    candidates = np.arange(bpm * (1 - REFINE_RANGE), bpm * (1 + REFINE_RANGE), REFINE_STEP_BPM)
    return float(min(candidates, key=lambda c: _fit_grid(onsets, c)[0]))


def _nearest_standard_length(quarters: float) -> float:
    """Voicing-based lengths overshoot by pYIN's window, so snap them to common note values."""
    if quarters > STANDARD_LENGTHS[-1]:
        return float(round(quarters))
    return min(STANDARD_LENGTHS, key=lambda length: abs(length - quarters))


def quantize(notes: list[NoteEvent], bpm: float) -> list[QuantizedNote]:
    if not notes:
        return []

    beat_s = 60.0 / bpm
    _, grid_offset_s = _fit_grid(np.array([n.onset_s for n in notes]), bpm)
    first_step = round((notes[0].onset_s - grid_offset_s) / beat_s / GRID_QUARTERS)

    def snap(t: float) -> float:
        step = round((t - grid_offset_s) / beat_s / GRID_QUARTERS)
        return (step - first_step) * GRID_QUARTERS

    starts: list[float] = []
    for note in notes:
        start = snap(note.onset_s)
        if starts and start <= starts[-1]:
            start = starts[-1] + GRID_QUARTERS
        starts.append(start)

    result = []
    for i, note in enumerate(notes):
        start = starts[i]
        voiced_end = max(snap(note.offset_s), start + GRID_QUARTERS)
        next_start = starts[i + 1] if i + 1 < len(notes) else None

        if next_start is not None and next_start - voiced_end < MIN_REST_QUARTERS:
            end = next_start
        else:
            end = start + _nearest_standard_length(voiced_end - start)
            if next_start is not None:
                end = min(end, next_start)
        result.append(QuantizedNote(note.midi, start, end - start))

        if next_start is not None and next_start > end:
            result.append(QuantizedNote(None, end, next_start - end))
    return result
