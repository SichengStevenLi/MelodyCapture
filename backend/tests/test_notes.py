import numpy as np
import pytest

from app.pipeline.notes import NoteEvent, detect_onsets, segment_notes
from app.pipeline.pitch import HOP_LENGTH, PitchTrack, track_pitch
from app.pipeline.preprocess import normalize, trim_silence

SCALE = ["C4", "D4", "E4", "F4", "G4"]


def transcribe(y: np.ndarray, sr: int, use_onsets: bool = True) -> list[NoteEvent]:
    y = trim_silence(normalize(y))
    onsets = detect_onsets(y, sr) if use_onsets else np.array([], dtype=int)
    return segment_notes(track_pitch(y, sr), onsets, sr)


def names(notes: list[NoteEvent]) -> list[str]:
    return [n.name for n in notes]


def test_scale(make_melody, sr):
    assert names(transcribe(make_melody(SCALE), sr)) == SCALE


def test_scale_onsets_are_evenly_spaced(make_melody, sr):
    notes = transcribe(make_melody(SCALE, note_s=0.4), sr)
    gaps = np.diff([n.onset_s for n in notes])
    assert gaps == pytest.approx(0.4, abs=0.05)


def test_repeated_note_is_split_by_onsets(make_melody, sr):
    assert names(transcribe(make_melody(["A4"] * 4), sr)) == ["A4"] * 4


def test_mary_had_a_little_lamb(make_melody, sr):
    tune = ["E4", "D4", "C4", "D4", "E4", "E4", "E4"]
    assert names(transcribe(make_melody(tune), sr)) == tune


def test_rest_between_notes(make_melody, sr):
    notes = transcribe(make_melody(["C4", None, "E4"]), sr)
    assert names(notes) == ["C4", "E4"]
    assert notes[1].onset_s - notes[0].offset_s > 0.3


def test_fast_sixteenth_notes(make_melody, sr):
    run = SCALE + ["A4", "B4", "C5"]
    assert names(transcribe(make_melody(run, note_s=0.12), sr)) == run


def test_legato_splits_on_pitch_without_onsets(make_melody, sr):
    notes = transcribe(make_melody(SCALE, plucked=False), sr, use_onsets=False)
    assert names(notes) == SCALE


def test_half_steps_split_without_onsets(make_melody, sr):
    steps = ["E4", "F4", "F#4"]
    notes = transcribe(make_melody(steps, plucked=False), sr, use_onsets=False)
    assert names(notes) == steps


def test_brief_octave_glitch_does_not_split_note(sr):
    f0 = np.full(80, 440.0)
    f0[40:42] = 880.0
    track = PitchTrack(
        times=np.arange(80) * HOP_LENGTH / sr,
        f0_hz=f0,
        voiced=np.ones(80, dtype=bool),
        voiced_prob=np.ones(80),
        hop_length=HOP_LENGTH,
    )
    assert names(segment_notes(track, np.array([], dtype=int), sr)) == ["A4"]


def test_white_noise_produces_no_notes(sr):
    noise = 0.1 * np.random.default_rng(0).standard_normal(int(1.5 * sr)).astype(np.float32)
    assert transcribe(noise, sr) == []


def test_noisy_scale_keeps_only_scale_pitches(make_melody, sr):
    y = make_melody(SCALE)
    y = y + 0.02 * np.random.default_rng(0).standard_normal(len(y)).astype(np.float32)
    detected = names(transcribe(y, sr))
    # Noise can split a held note into two, so compare with repeats collapsed.
    collapsed = [n for i, n in enumerate(detected) if i == 0 or n != detected[i - 1]]
    assert collapsed == SCALE


def test_notes_are_ordered_and_have_positive_duration(make_melody, sr):
    notes = transcribe(make_melody(SCALE), sr)
    assert all(n.duration_s > 0 for n in notes)
    assert all(a.offset_s <= b.onset_s + 1e-9 for a, b in zip(notes, notes[1:]))
