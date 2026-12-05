# MelodyCapture local demo

Start the existing API in one terminal:

```sh
cd /Users/richard/MelodyCapture/backend
source .venv/bin/activate
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Start the frontend in another:

```sh
cd /Users/richard/MelodyCapture/frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173, choose an MP3 or WAV (up to 10 MiB), and click **Transcribe audio**. The page displays real API results, a preview of the first 12 measures, original audio playback, detected notes, and complete PDF/MusicXML/JSON downloads.

Vite forwards `/api/*` to `http://127.0.0.1:8000/*`. Both servers must be running. This proxy is for local development; production hosting needs its own API routing. The existing backend accepts only a file, so the UI does not expose engine, meter, or tempo controls. Its current single-melody engine is not a polyphonic piano transcriber.

**Stop waiting** aborts the browser request; backend processing may continue. Errors remain visible and can be retried. Longer recordings may take several minutes (the local proxy timeout is 10 minutes).

Checks: `npm run build` and `npm run lint`.


**Download PDF** exports the entire score as vector notation on A4 pages, independently of the 12-measure preview. PDF libraries load on demand.
