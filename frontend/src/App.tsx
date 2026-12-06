import { useEffect, useRef, useState } from "react";
import RecordingInput from "./RecordingInput";
import WaveformAudioPlayer from "./WaveformAudioPlayer";
import { ScorePreview } from "./ScorePreview";
import { PdfDownload } from "./PdfDownload";
import "./App.css";

type Note = {
  midi: number;
  name: string;
  onset_s: number;
  duration_s: number;
  quarter_length: number;
};

type Transcription = {
  tempo_bpm: number;
  notes: Note[];
  musicxml: string;
  processing_ms: number;
};

function download(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [engine, setEngine] = useState("pyin");
  const [tempo, setTempo] = useState("");
  const [start, setStart] = useState("0");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Transcription | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Abort the request if the app unmounts.
  useEffect(() => () => request.current?.abort(), []);

  // Teammates' real processing elapsed-time display (not a 15-second demo timer).
  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  function returnHome() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setFile(null);
    setResult(null);
    setElapsed(0);
    setError("");
    setShowConfirm(false);
  }

  // Called by either the microphone recording or the local MP3/WAV upload.
  async function transcribe(next: File) {
    if (request.current) return;

    if (!/\.(mp3|wav)$/i.test(next.name)) {
      setError("Choose an MP3 or WAV file.");
      return;
    }
    if (!next.size) {
      setError("This file is empty. Choose another recording.");
      return;
    }
    if (next.size > 10 * 1024 * 1024) {
      setError("Choose a file smaller than 10 MiB.");
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setFile(next);
    setBusy(true);
    setElapsed(0);
    setResult(null);
    setError("");
    setShowConfirm(false);

    const body = new FormData();
    body.append("file", next);

    try {
      const apiBase = import.meta.env.PROD
        ? "https://melodycapture-api-139076769873.us-west1.run.app"
        : "/api";
      // Preserve the team's real backend endpoint and result format.
      const response = await fetch(`${apiBase}/transcribe?engine=${engine}&start_s=${encodeURIComponent(start || "0")}${tempo ? `&tempo_bpm=${encodeURIComponent(tempo)}` : ""}`, {
        method: "POST",
        body,
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          typeof data?.detail === "string"
            ? data.detail
            : `Transcription failed (${response.status}). Check that the backend is running on port 8000.`,
        );
      }
      if (!data || typeof data.musicxml !== "string" || !Array.isArray(data.notes)) {
        throw new Error("The backend returned an unexpected response.");
      }

      if (request.current === controller) {
        setResult(data as Transcription);
      }
    } catch (cause) {
      if (!controller.signal.aborted && request.current === controller) {
        setError(
          cause instanceof TypeError
            ? "Cannot reach the backend. Start the API on port 8000, then retry."
            : cause instanceof Error
              ? cause.message
              : "Transcription failed. Please retry.",
        );
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        setShowConfirm(false);
      }
    }
  }

  const stem = file?.name.replace(/\.[^.]+$/, "") || "transcription";

  return (
    <main className="page">
      <section className="content">
        <h1>MelodyCapture</h1>
        <p className="subtitle">
          Upload a music audio file to transcribe it into sheet music.
        </p>

        {!file ? (
          <>
            <fieldset className="mc-settings">
              <legend>Transcription settings</legend>
              <label className="mc-setting">
                <span>Source</span>
                <select value={engine} onChange={e => setEngine(e.target.value)}>
                  <option value="pyin">Single melody (voice, one instrument)</option>
                  <option value="piano">Piano with chords</option>
                </select>
              </label>
              <label className="mc-setting">
                <span>Tempo (BPM)</span>
                <input type="number" min="20" max="300" placeholder="Automatic" value={tempo} onChange={e => setTempo(e.target.value)} />
              </label>
              <label className="mc-setting">
                <span>Music starts at (seconds)</span>
                <input type="number" min="0" step="0.1" value={start} onChange={e => setStart(e.target.value)} />
              </label>
              <p className="mc-settings-hint">
                Leave tempo blank to detect it automatically. Set the start just before the first note. Piano mode assumes 4/4 at a steady tempo.
              </p>
            </fieldset>
            <RecordingInput onSubmit={(next) => void transcribe(next)} />
            {error && <p className="mc-app-error" role="alert">{error}</p>}
          </>
        ) : result ? (
          <div className="upload-box result-box">
            <h2 className="result-heading">Transcription complete</h2>
            <p className="result-meta" role="status">
              {result.notes.length} notes · {result.tempo_bpm} BPM ·{" "}
              {(result.processing_ms / 1000).toFixed(1)}s processing
            </p>

            <div className="score-preview">
              <ScorePreview musicxml={result.musicxml} />
            </div>

            <div className="result-audio-section">
              <h3>Original audio</h3>
              <p className="result-filename">{file.name}</p>
              <WaveformAudioPlayer file={file} />
            </div>

            <div className="result-actions">
              <PdfDownload
                key={result.musicxml}
                musicxml={result.musicxml}
                filename={stem}
              />
              <button
                type="button"
                onClick={() => download(result.musicxml, `${stem}.musicxml`, "application/vnd.recordare.musicxml+xml")}
              >
                Download MusicXML
              </button>
              <button
                type="button"
                className="result-action-secondary"
                onClick={() => download(JSON.stringify(result, null, 2), `${stem}.json`, "application/json")}
              >
                Download JSON
              </button>
            </div>
            <p className="result-help">
              Open MusicXML in a notation editor to inspect, edit, or print the full score.
            </p>

            <details className="result-note-details">
              <summary>Detected notes (first 100)</summary>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Note</th>
                      <th>MIDI</th>
                      <th>Start (s)</th>
                      <th>Duration (s)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.notes.slice(0, 100).map((note, index) => (
                      <tr key={index}>
                        <td>{note.name}</td>
                        <td>{note.midi}</td>
                        <td>{note.onset_s.toFixed(3)}</td>
                        <td>{note.duration_s.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>

            <div className="result-footer-actions">
              <button type="button" onClick={returnHome}>
                Transcribe another file
              </button>
            </div>
          </div>
        ) : (
          <div className="upload-box upload-box--loading" role={error ? undefined : "status"} aria-live={error ? undefined : "polite"}>
            {busy ? (
              <>
                <div className="loading-spinner" aria-hidden="true" />
                <strong>Transcribing your audio...</strong>
                <span>Analyzing pitches and rhythm · {elapsed}s elapsed.</span>
                <span className="processing-note">Longer recordings can take several minutes.</span>
                <small className="loading-filename">{file.name}</small>
                <button
                  type="button"
                  className="back-button"
                  onClick={() => setShowConfirm(true)}
                >
                  Choose another file
                </button>
              </>
            ) : (
              <>
                <strong>Transcription could not be completed</strong>
                <p className="transcription-error" role="alert">{error || "Please try again."}</p>
                <small className="loading-filename">{file.name}</small>
                <div className="transcription-retry-actions">
                  <button type="button" onClick={() => void transcribe(file)}>
                    Retry transcription
                  </button>
                  <button type="button" onClick={returnHome}>
                    Choose another file
                  </button>
                </div>
              </>
            )}

            {showConfirm && busy && (
              <div className="confirmation-overlay">
                <div
                  className="confirmation-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="confirm-title"
                >
                  <h2 id="confirm-title">Stop transcription?</h2>
                  <p>
                    Choosing another file will stop waiting for this transcription.
                    Are you sure you want to continue?
                  </p>
                  <div className="confirmation-actions">
                    <button
                      type="button"
                      className="confirm-cancel"
                      onClick={() => setShowConfirm(false)}
                    >
                      Keep processing
                    </button>
                    <button
                      type="button"
                      className="confirm-stop"
                      onClick={returnHome}
                    >
                      Stop &amp; change file
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
