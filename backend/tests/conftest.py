import librosa
import numpy as np
import pytest

SAMPLE_RATE = 22050


def sine_wave(freq_hz: float, duration_s: float, sr: int = SAMPLE_RATE, amplitude: float = 0.5) -> np.ndarray:
    t = np.arange(int(sr * duration_s)) / sr
    return (amplitude * np.sin(2 * np.pi * freq_hz * t)).astype(np.float32)


def melody(
    notes: list[str | None],
    note_s: float = 0.4,
    plucked: bool = True,
    sr: int = SAMPLE_RATE,
) -> np.ndarray:
    """Notes like ["C4", None, "E4"] (None is a rest), padded with 0.5 s of silence."""
    parts = []
    for name in notes:
        if name is None:
            parts.append(np.zeros(int(sr * note_s), dtype=np.float32))
            continue
        tone = sine_wave(librosa.note_to_hz(name), note_s, sr)
        if plucked:
            tone *= np.exp(-4 * np.arange(len(tone)) / sr).astype(np.float32)
        parts.append(tone)

    y = np.concatenate(parts)
    # Fade the last note so it doesn't end in a click, which reads as an extra onset.
    fade = int(0.05 * sr)
    y[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    silence = np.zeros(sr // 2, dtype=np.float32)
    return np.concatenate([silence, y, silence])


@pytest.fixture
def sr() -> int:
    return SAMPLE_RATE


@pytest.fixture
def make_tone():
    return sine_wave


@pytest.fixture
def make_melody():
    return melody


@pytest.fixture
def a4_tone() -> np.ndarray:
    return sine_wave(440.0, 1.0)
