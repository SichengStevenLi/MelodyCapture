from dataclasses import dataclass

import librosa
import numpy as np

FMIN_HZ = librosa.note_to_hz("C2")
FMAX_HZ = librosa.note_to_hz("C7")
FRAME_LENGTH = 2048
HOP_LENGTH = 256


@dataclass
class PitchTrack:
    times: np.ndarray
    f0_hz: np.ndarray
    voiced: np.ndarray
    voiced_prob: np.ndarray
    hop_length: int


def track_pitch(
    y: np.ndarray,
    sr: int,
    fmin: float = FMIN_HZ,
    fmax: float = FMAX_HZ,
) -> PitchTrack:
    f0, voiced, voiced_prob = librosa.pyin(
        y,
        sr=sr,
        fmin=fmin,
        fmax=fmax,
        frame_length=FRAME_LENGTH,
        hop_length=HOP_LENGTH,
    )
    times = librosa.times_like(f0, sr=sr, hop_length=HOP_LENGTH)
    return PitchTrack(
        times=times,
        f0_hz=f0,
        voiced=voiced,
        voiced_prob=voiced_prob,
        hop_length=HOP_LENGTH,
    )
