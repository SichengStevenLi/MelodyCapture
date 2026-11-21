from pydantic import BaseModel


class Note(BaseModel):
    midi: int
    name: str
    onset_s: float
    duration_s: float
    quarter_length: float


class TranscriptionResponse(BaseModel):
    tempo_bpm: float
    notes: list[Note]
    musicxml: str
    processing_ms: int
