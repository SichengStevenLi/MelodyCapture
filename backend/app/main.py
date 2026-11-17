from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile

app = FastAPI(title="MelodyCapture API")

ALLOWED_EXTENSIONS = {".mp3", ".wav"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/transcribe")
async def transcribe(file: UploadFile):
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

    return {
        "filename": file.filename,
        "size_bytes": len(audio),
        "tempo_bpm": None,
        "notes": [],
        "musicxml": None,
    }
