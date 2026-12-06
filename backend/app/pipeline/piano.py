"""Piano detection and conservative steady-tempo score preparation."""
from pathlib import Path
from threading import Lock
import librosa
import numpy as np
from app.pipeline.notes import NoteEvent
from app.pipeline.rhythm import GRID_QUARTERS, QuantizedNote, STANDARD_LENGTHS, _fit_grid

LEAD_IN_MAX_BEATS = 4
LEAD_IN_GAP_BEATS = 8

_lock = Lock()
_model = None

def detect_piano(y, sr):
    global _model
    checkpoint = Path(__file__).resolve().parents[2] / 'models/piano.pth'
    if not checkpoint.exists():
        raise RuntimeError('Piano model is not installed.')
    try:
        import torch
        from piano_transcription_inference import PianoTranscription
    except ImportError as exc:
        raise RuntimeError('Piano dependencies are not installed. Run pip install -r requirements.txt.') from exc
    with _lock:
        if _model is None:
            torch.set_num_threads(4)
            _model = PianoTranscription(checkpoint_path=str(checkpoint), device='cpu')
        result = _model.transcribe(librosa.resample(y, orig_sr=sr, target_sr=16000), None)
    return sorted([NoteEvent(int(n['midi_note']), float(n['onset_time']), float(n['offset_time']))
                   for n in result['est_note_events'] if n['offset_time']-n['onset_time'] >= .07],
                  key=lambda n: (n.onset_s, n.midi))

def _drop_lead_in(notes, beat):
    """Drop an intro chime/click: a sub-bar burst followed by at least two silent bars."""
    onsets = sorted(n.onset_s for n in notes)
    for before, after in zip(onsets, onsets[1:]):
        if before - onsets[0] >= LEAD_IN_MAX_BEATS * beat:
            break
        if after - before >= LEAD_IN_GAP_BEATS * beat:
            return [n for n in notes if n.onset_s >= after]
    return notes


def prepare_piano(notes, bpm):
    """Align the passage to the beat grid most onsets agree on; retain substantial overlaps."""
    beat = 60 / bpm
    notes = _drop_lead_in(notes, beat)
    if not notes:
        return []
    onsets = np.array([n.onset_s for n in notes])
    _, grid_offset = _fit_grid(onsets, bpm)
    steps = np.round((onsets - grid_offset) / beat / GRID_QUARTERS).astype(int)
    per_beat = round(1 / GRID_QUARTERS)
    on_beat = np.bincount(steps % per_beat, minlength=per_beat).argmax()
    origin = steps.min() - (steps.min() - on_beat) % per_beat
    result = []
    for n, step in zip(notes, steps):
        start = float((step - origin) * GRID_QUARTERS)
        release = n.offset_s
        following = [m.onset_s for m in notes
                     if m.onset_s > n.onset_s + .08
                     and (m.midi >= 60) == (n.midi >= 60)]
        if following:
            next_onset = min(following)
            if 0 < release - next_onset <= .35 * beat:
                release = next_onset
        length = (release-n.onset_s)/beat
        nearest = min(STANDARD_LENGTHS, key=lambda v: abs(v-length))
        # Only correct small release/timing deviations; do not erase long sustains.
        length = nearest if abs(nearest-length) <= .2 else max(.25, round(length*4)/4)
        result.append(QuantizedNote(n.midi, start, length))
    return result
