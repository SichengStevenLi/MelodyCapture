from dataclasses import dataclass

import librosa
import numpy as np

from app.pipeline.pitch import HOP_LENGTH, PitchTrack

PITCH_JUMP_SEMITONES = 1.0
# A jump must last this many voiced frames (~35 ms at hop 256) to split a note,
# so single-frame pitch glitches don't break one note into two.
JUMP_CONFIRM_FRAMES = 3
# pYIN's ~93 ms window bleeds pitch up to ~60 ms across note boundaries.
MIN_NOTE_DURATION_S = 0.07
MIN_VOICED_RATIO = 0.5
# Real notes measured 0.37-0.95 even in heavy noise; noise-only segments 0.01-0.09.
MIN_VOICED_PROB = 0.2


@dataclass
class NoteEvent:
    midi: int
    onset_s: float
    offset_s: float

    @property
    def duration_s(self) -> float:
        return self.offset_s - self.onset_s

    @property
    def name(self) -> str:
        return midi_to_name(self.midi)


def hz_to_midi(f0_hz: np.ndarray | float) -> np.ndarray | float:
    """m = 69 + 12 * log2(f / 440). NaN (unvoiced) frames stay NaN."""
    return librosa.hz_to_midi(f0_hz)


def midi_to_name(midi: float) -> str:
    return librosa.midi_to_note(int(round(midi)), unicode=False)


def hz_to_name(hz: float) -> str:
    return midi_to_name(hz_to_midi(hz))


def detect_onsets(y: np.ndarray, sr: int, hop_length: int = HOP_LENGTH) -> np.ndarray:
    """Note start frames, on the same frame grid as pitch.track_pitch."""
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop_length)
    return librosa.onset.onset_detect(
        onset_envelope=onset_env,
        sr=sr,
        hop_length=hop_length,
        backtrack=True,
        units="frames",
    )


def _split_on_pitch_jumps(midi: np.ndarray, start: int, end: int) -> list[int]:
    """Frames inside [start, end) where a new note begins without an onset."""
    voiced_idx = [i for i in range(start, end) if not np.isnan(midi[i])]
    splits = []
    piece = []
    for k, i in enumerate(voiced_idx):
        if len(piece) >= JUMP_CONFIRM_FRAMES:
            reference = np.median(piece)
            upcoming = midi[voiced_idx[k : k + JUMP_CONFIRM_FRAMES]]
            if len(upcoming) == JUMP_CONFIRM_FRAMES and np.all(
                np.abs(upcoming - reference) >= PITCH_JUMP_SEMITONES
            ):
                splits.append(i)
                piece = []
        piece.append(midi[i])
    return splits


def segment_notes(track: PitchTrack, onset_frames: np.ndarray, sr: int) -> list[NoteEvent]:
    midi = hz_to_midi(track.f0_hz)
    n_frames = len(midi)
    frame_s = track.hop_length / sr
    onsets = {int(f) for f in onset_frames if 0 <= f < n_frames}

    onset_bounds = sorted(onsets | {0, n_frames})
    jump_splits = {
        frame
        for start, end in zip(onset_bounds[:-1], onset_bounds[1:])
        for frame in _split_on_pitch_jumps(midi, start, end)
    }
    boundaries = sorted(set(onset_bounds) | jump_splits)

    notes = []
    for start, end in zip(boundaries[:-1], boundaries[1:]):
        voiced = np.flatnonzero(~np.isnan(midi[start:end])) + start
        if voiced.size == 0:
            continue
        first = start if start in onsets else voiced[0]
        last = voiced[-1] + 1
        voiced_ratio = voiced.size / (last - voiced[0])
        confidence = np.median(track.voiced_prob[voiced[0] : last])
        if (
            (last - first) * frame_s < MIN_NOTE_DURATION_S
            or voiced_ratio < MIN_VOICED_RATIO
            or confidence < MIN_VOICED_PROB
        ):
            continue
        notes.append(
            NoteEvent(
                midi=int(round(np.median(midi[voiced]))),
                onset_s=float(first * frame_s),
                offset_s=float(last * frame_s),
            )
        )
    return notes
