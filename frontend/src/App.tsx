
import { useState, type ChangeEvent } from "react";
import "./App.css";


function App() {
  const [file, setFile] = useState<File | null>(null);

  
  return (
    <main className="page">
      <section className="content">
      <h1>MelodyCapture</h1>

      <p className="subtitle">
        Upload a music audio file to transcribe it
        into sheet music.
      </p>

      {!file ? (
        <label className="upload-box">
          <input
            type="file"
            accept=".mp3,.wav,audio/mpeg,audio/wav"
            onChange={(e) =>
              setFile(e.target.files?.[0] ?? null)
            }
          />

          <svg
            width="36"
            height="36"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" />
          </svg>

          <strong>Upload a file here</strong>
          <span>Tap to browse files</span>
          <small>MP3, WAV</small>
        </label>
      ) : (
        <div
          className="upload-box upload-box--loading"
          role="status"
          aria-live="polite"
        >
          <div className="loading-spinner" aria-hidden="true" />

          <strong>Transcribing your audio...</strong>

          <span>Analyzing pitches and note durations.</span>

          <small className="loading-filename">
            {file.name}
          </small>

          <button
            className="back-button"
            onClick={() => setFile(null)}
          >
            Choose another file
          </button>
        </div>
      )}
      </section>
    </main>
  );
}

export default App;
