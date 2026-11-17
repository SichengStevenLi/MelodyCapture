import librosa
import numpy as np


def hz_to_midi(f0_hz: np.ndarray | float) -> np.ndarray | float:
    """m = 69 + 12 * log2(f / 440). NaN (unvoiced) frames stay NaN."""
    return librosa.hz_to_midi(f0_hz)


def midi_to_name(midi: float) -> str:
    return librosa.midi_to_note(int(round(midi)), unicode=False)


def hz_to_name(hz: float) -> str:
    return midi_to_name(hz_to_midi(hz))
