import librosa
import numpy as np

from app.pipeline.pitch import HOP_LENGTH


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
