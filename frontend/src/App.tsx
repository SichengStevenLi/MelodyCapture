
import { useState, useRef } from "react";
import "./App.css";


function App() {
  const [file, setFile] = useState<File | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const uploadBoxRef = useRef<HTMLDivElement>(null);

  const [popupCenter, setPopupCenter] = useState({
    x: 0,
    y: 0,
  });

  function handleChooseAnotherFile() {
    const box = uploadBoxRef.current;

    if (box) {
      const rect = box.getBoundingClientRect();

      setPopupCenter({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }

    setShowConfirm(true);
  } 

  function handleConfirmChange() {
    setFile(null);
    setShowConfirm(false);
  }

  function handleCancelChange() {
    setShowConfirm(false);
  }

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
          ref={uploadBoxRef}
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
            onClick={handleChooseAnotherFile}
          >
            Choose another file
          </button>
      
        </div>
      )}
      </section>

      {/* Confirmation popup */}
      {showConfirm && (
        <div className="confirmation-overlay">
          <div
            className="confirmation-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            style={{
              left: popupCenter.x,
              top: popupCenter.y,
            }}
          >
            <h2 id="confirm-title">
              Stop transcription?
            </h2>

            <p>
              Uploading another file will stop the
              current transcription. Are you sure
              you want to continue?
            </p>

            <div className="confirmation-actions">
              <button
                className="confirm-cancel"
                onClick={handleCancelChange}
              >
                Keep processing
              </button>

              <button
                className="confirm-stop"
                onClick={handleConfirmChange}
              >
                Stop & change file
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}

export default App;

