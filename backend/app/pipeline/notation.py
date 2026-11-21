from music21 import clef, metadata, meter, note, stream, tempo
from music21.musicxml.m21ToXml import GeneralObjectExporter

from app.pipeline.rhythm import QuantizedNote

BEATS_PER_MEASURE = 4.0


def build_score(notes: list[QuantizedNote], bpm: float, title: str = "MelodyCapture") -> stream.Score:
    part = stream.Part()
    part.append(clef.TrebleClef())
    part.append(meter.TimeSignature("4/4"))
    part.append(tempo.MetronomeMark(number=round(bpm)))

    for n in notes:
        element = note.Rest() if n.is_rest else note.Note(n.midi)
        element.quarterLength = n.quarter_length
        part.append(element)

    total = sum(n.quarter_length for n in notes)
    remainder = -total % BEATS_PER_MEASURE
    if remainder or not notes:
        part.append(note.Rest(quarterLength=remainder or BEATS_PER_MEASURE))

    score = stream.Score()
    score.metadata = metadata.Metadata(title=title)
    score.insert(0, part)
    return score


def to_musicxml(notes: list[QuantizedNote], bpm: float, title: str = "MelodyCapture") -> str:
    """MusicXML string; notes that cross a barline are split and tied."""
    exporter = GeneralObjectExporter(build_score(notes, bpm, title))
    return exporter.parse().decode("utf-8")
