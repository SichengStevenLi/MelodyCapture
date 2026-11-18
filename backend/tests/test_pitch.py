import librosa
import numpy as np
import pytest

from app.pipeline.notes import hz_to_midi, midi_to_name
from app.pipeline.pitch import track_pitch


def detected_midi(y: np.ndarray, sr: int) -> float:
    track = track_pitch(y, sr)
    return hz_to_midi(np.nanmedian(track.f0_hz))


def test_a4_is_midi_69(a4_tone, sr):
    assert round(detected_midi(a4_tone, sr)) == 69


def test_a4_is_named_a4(a4_tone, sr):
    assert midi_to_name(detected_midi(a4_tone, sr)) == "A4"


@pytest.mark.parametrize("note", ["C2", "E3", "C4", "F#4", "C5", "C7"])
def test_detects_notes_across_range(note, make_tone, sr):
    tone = make_tone(librosa.note_to_hz(note), 0.5)
    assert midi_to_name(detected_midi(tone, sr)) == note


def test_steady_tone_is_voiced(a4_tone, sr):
    track = track_pitch(a4_tone, sr)
    assert track.voiced.mean() > 0.9


def test_silence_is_unvoiced(sr):
    track = track_pitch(np.zeros(sr, dtype=np.float32), sr)
    assert not track.voiced.any()
    assert np.isnan(track.f0_hz).all()


def test_times_match_frames(a4_tone, sr):
    track = track_pitch(a4_tone, sr)
    assert len(track.times) == len(track.f0_hz) == len(track.voiced)
    assert track.times[-1] == pytest.approx(len(a4_tone) / sr, abs=0.05)
