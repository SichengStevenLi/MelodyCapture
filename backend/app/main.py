from fastapi import FastAPI

app = FastAPI(title="MelodyCapture API")


@app.get("/health")
def health():
    return {"status": "ok"}
