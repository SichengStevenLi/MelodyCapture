import pytest
from music21 import converter
from app.pipeline.notes import NoteEvent
from app.pipeline.piano import prepare_piano
from app.pipeline.notation import piano_musicxml

def test_release_noise_and_origin():
    notes = [NoteEvent(64,7.14,7.75), NoteEvent(55,7.14,8.4), NoteEvent(64,7.76,8.4)]
    result = prepare_piano(notes,96)
    assert [n.start_quarters for n in result] == [0,0,1]
    assert [n.quarter_length for n in result] == [1,2,1]
    score = converter.parseData(piano_musicxml(result,96))
    assert len(score.parts) == 2
    assert len(list(score.recurse().notes)) == 3

def test_keeps_long_overlap_and_dotted_rhythm():
    result = prepare_piano([NoteEvent(60,0,2.5),NoteEvent(64,.625,1.563)],96)
    assert [n.quarter_length for n in result] == [4,1.5]
    assert result[1].start_quarters == 1

def test_drops_intro_chime_and_aligns_to_beat():
    beat = 60 / 96
    melody = [NoteEvent(64, 7.2 + i * beat, 7.2 + (i + .9) * beat) for i in range(8)]
    result = prepare_piano([NoteEvent(73, 0, 1.2), NoteEvent(61, 0, 1.2)] + melody, 96)
    assert [n.midi for n in result] == [64] * 8
    assert [n.start_quarters for n in result] == list(range(8))

def test_white_keys_have_no_printed_naturals():
    xml = piano_musicxml(prepare_piano([NoteEvent(60, 0, .6), NoteEvent(48, 0, .6)], 96), 96)
    assert '<accidental>' not in xml

def test_short_release_overlap_does_not_create_second_voice():
    result = prepare_piano([NoteEvent(67,0,.85),NoteEvent(65,.625,1.25)],96)
    assert [n.quarter_length for n in result] == [1.5,1]  # overlap exceeds conservative limit
    result = prepare_piano([NoteEvent(67,0,.82),NoteEvent(65,.625,1.25)],96)
    assert [n.quarter_length for n in result] == [1,1]
