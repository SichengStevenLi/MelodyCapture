# MelodyCapture Backend

FastAPI server that transcribes monophonic audio recordings into sheet music.

## Requirements

- Python 3.10+
- (Optional) ffmpeg

`soundfile` bundles libsndfile, which can decode WAV and MP3 on its own. If an
upload fails to load (for example, formats like `.m4a` or `.webm` recorded by
a phone), install ffmpeg so librosa can fall back to it:

```bash
brew install ffmpeg
```

## Setup

From the `backend/` directory:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Running the server

```bash
uvicorn app.main:app --reload
```

The server runs at `http://localhost:8000`. Interactive API docs are at
`http://localhost:8000/docs`.

## Endpoints

| Method | Path          | Description                                  |
| ------ | ------------- | -------------------------------------------- |
| GET    | `/health`     | Health check                                 |
| POST   | `/transcribe` | Upload an `.mp3` or `.wav` file (max 10 MB)  |

Example:

```bash
curl -F "file=@melody.wav" http://localhost:8000/transcribe
```

## Project structure

```
backend/
  requirements.txt
  app/
    main.py              API routes
    schemas.py           Response models
    pipeline/
      preprocess.py      Load audio as mono 22050 Hz, normalize, trim silence
      pitch.py           pYIN pitch tracking
      notes.py           Onset detection and note segmentation
      rhythm.py          Tempo estimation and quantization to a sixteenth grid
      notation.py        MusicXML generation with music21
      transcribe.py      Runs the full pipeline
```
