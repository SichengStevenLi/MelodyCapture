from typing import Literal
import io
import time
from pathlib import Path

import soundfile as sf
from fastapi import FastAPI, HTTPException, UploadFile, Query
from starlette.concurrency import run_in_threadpool

from app.pipeline.transcribe import transcribe as run_pipeline
from app.schemas import Note, TranscriptionResponse

from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="MelodyCapture API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://melody-capture.vercel.app"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

ALLOWED_EXTENSIONS = {".mp3", ".wav"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/transcribe", response_model=TranscriptionResponse)
async def transcribe(file: UploadFile, engine: Literal["pyin", "piano"] = "pyin", tempo_bpm: float | None = Query(None, ge=20, le=300), start_s: float = Query(0, ge=0)):
    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=f"Unsupported file type. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    audio = bytearray()
    while chunk := await file.read(CHUNK_SIZE):
        audio.extend(chunk)
        if len(audio) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File is larger than {MAX_UPLOAD_BYTES // (1024 * 1024)} MB",
            )

    if not audio:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    started = time.perf_counter()
    try:
        result = await run_in_threadpool(run_pipeline, io.BytesIO(audio), engine=engine, tempo_bpm=tempo_bpm, start_s=start_s)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except sf.LibsndfileError:
        raise HTTPException(status_code=400, detail="Could not decode audio file")
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    processing_ms = round((time.perf_counter() - started) * 1000)

    sounding = [q for q in result.quantized if not q.is_rest]
    return TranscriptionResponse(
        tempo_bpm=round(result.tempo_bpm, 1),
        notes=[
            Note(
                midi=n.midi,
                name=n.name,
                onset_s=round(n.onset_s, 3),
                duration_s=round(n.duration_s, 3),
                quarter_length=q.quarter_length,
            )
            for n, q in zip(result.notes, sounding)
        ],
        musicxml=result.musicxml,
        processing_ms=processing_ms,
    )
