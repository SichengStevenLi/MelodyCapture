import numpy as np
import pytest

SAMPLE_RATE = 22050


def sine_wave(freq_hz: float, duration_s: float, sr: int = SAMPLE_RATE, amplitude: float = 0.5) -> np.ndarray:
    t = np.arange(int(sr * duration_s)) / sr
    return (amplitude * np.sin(2 * np.pi * freq_hz * t)).astype(np.float32)


@pytest.fixture
def sr() -> int:
    return SAMPLE_RATE


@pytest.fixture
def make_tone():
    return sine_wave


@pytest.fixture
def a4_tone() -> np.ndarray:
    return sine_wave(440.0, 1.0)
