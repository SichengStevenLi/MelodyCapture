from music21 import clef, metadata, meter, note, pitch, stream, tempo
from music21.musicxml.m21ToXml import GeneralObjectExporter

from app.pipeline.rhythm import QuantizedNote

BEATS_PER_MEASURE = 4.0


def _pitch(midi: int) -> pitch.Pitch:
    """music21 marks white keys built from MIDI numbers with an explicit natural, which then prints."""
    p = pitch.Pitch(midi=midi)
    if p.accidental is not None and p.accidental.alter == 0:
        p.accidental = None
    return p


def build_score(notes: list[QuantizedNote], bpm: float, title: str = "MelodyCapture") -> stream.Score:
    sounding = [note.Note(_pitch(n.midi)) for n in notes if not n.is_rest]
    part = stream.Part()
    part.append(clef.bestClef(stream.Stream(sounding)) if sounding else clef.TrebleClef())
    part.append(meter.TimeSignature("4/4"))
    part.append(tempo.MetronomeMark(number=round(bpm)))

    for n in notes:
        element = note.Rest() if n.is_rest else note.Note(_pitch(n.midi))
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


def piano_musicxml(notes, bpm):
    from music21 import chord, layout
    score = stream.Score()
    parts = []
    for upper in (True, False):
        part = stream.PartStaff()
        part.insert(0, clef.TrebleClef() if upper else clef.BassClef())
        part.insert(0, meter.TimeSignature('4/4'))
        if upper:
            part.insert(0, tempo.MetronomeMark(number=round(bpm)))
        groups = {}
        for n in notes:
            if (n.midi >= 60) == upper:
                groups.setdefault((n.start_quarters, n.quarter_length), []).append(n.midi)
        voices, ends = [], []
        for (start, length), pitches in sorted(groups.items()):
            i = next((i for i,e in enumerate(ends) if e <= start), len(ends))
            if i == len(ends):
                voices.append(stream.Voice(id=i+1)); ends.append(0)
            if start > ends[i]:
                rest = note.Rest(quarterLength=start-ends[i])
                rest.style.hideObjectOnPrint = i > 0
                voices[i].insert(ends[i], rest)
            unique = [_pitch(m) for m in sorted(set(pitches))]
            item = chord.Chord(unique) if len(unique) > 1 else note.Note(unique[0])
            item.quarterLength = length
            voices[i].insert(start, item); ends[i] = start+length
        total = max((n.start_quarters+n.quarter_length for n in notes), default=4)
        total = max(4, total + (-total % 4))
        if not voices:
            voices, ends = [stream.Voice(id=1)], [0]
        for i,(voice,end) in enumerate(zip(voices,ends)):
            if end < total:
                rest = note.Rest(quarterLength=total-end)
                rest.style.hideObjectOnPrint = i > 0
                voice.insert(end, rest)
            part.insert(0,voice)
        score.insert(0,part); parts.append(part)
    score.insert(0,layout.StaffGroup(parts,symbol='brace',barTogether=True))
    return GeneralObjectExporter(score).parse().decode('utf-8')
