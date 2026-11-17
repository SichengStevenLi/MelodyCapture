from pathlib import Path
from typing import BinaryIO

import librosa
import numpy as np

SAMPLE_RATE = 22050
TRIM_TOP_DB = 30


def load_audio(source: str | Path | BinaryIO) -> np.ndarray:
    y, _ = librosa.load(source, sr=SAMPLE_RATE, mono=True)
    return y


def normalize(y: np.ndarray) -> np.ndarray:
    return librosa.util.normalize(y)


def trim_silence(y: np.ndarray, top_db: float = TRIM_TOP_DB) -> np.ndarray:
    trimmed, _ = librosa.effects.trim(y, top_db=top_db)
    return trimmed


def preprocess(source: str | Path | BinaryIO) -> tuple[np.ndarray, int]:
    y = load_audio(source)
    if not np.any(y):
        raise ValueError("Audio contains no sound")

    y = trim_silence(normalize(y))
    return y, SAMPLE_RATE
