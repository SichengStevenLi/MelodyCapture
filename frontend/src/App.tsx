
import { useState, useRef, useEffect } from "react";
import "./App.css";


function OriginalAudioPlayer({ file }: { file: File }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const player = audioRef.current;
    if (!player) return;

    const url = URL.createObjectURL(file);
    player.src = url;

    return () => {
      player.pause();
      player.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <audio
      ref={audioRef}
      controls
      preload="metadata"
      aria-label="Original uploaded audio"
    />
  );
}

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const uploadBoxRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState< "loading" | "preparing" | "complete" >("loading");
    useEffect(() => {
    if (!file) return;

    const preparingTimer = window.setTimeout(() => {
      setStage("preparing");
    }, 10000);

    // demo: automatically displays sample transcript after 15 seconds of no interaction
    const completeTimer = window.setTimeout(() => {
      setStage("complete");
    }, 15000);

    return () => {
      clearTimeout(preparingTimer);
      clearTimeout(completeTimer);
    };
  }, [file]);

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
            onChange={(e) => {
              const selectedFile = e.target.files?.[0] ?? null;
              setStage("loading");
              setFile(selectedFile);
            }}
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
        ) : stage === "complete" ? (
          <div className="upload-box result-box">
            <h2 className="result-heading">
              Transcription complete
            </h2>

            <div className="score-preview">
              <img
                src="/sample-sheet.svg"
                alt="Sample sheet music preview"
              />
            </div>

            <p className="result-demo-label">
              Sample transcription — preview only
            </p>

            <div className="result-audio-section">
              <h3>Original audio</h3>
              <p className="result-filename">{file.name}</p>
              <OriginalAudioPlayer file={file} />
            </div>

            <a
              className="result-download"
              href="/sample-sheet.svg"
              download="melodycapture-sample.svg"
            >
              Download transcription
            </a>
          </div>
        ) : (
          <div
            className="upload-box upload-box--loading"

          role="status"
          aria-live="polite"
        >
          <div className="loading-spinner" aria-hidden="true" />

        <strong>
          {stage === "preparing"
            ? "Preparing your sheet music..."
            : "Transcribing your audio..."}
        </strong>

        <span>
          {stage === "preparing"
            ? "Formatting your transcription."
            : "Analyzing pitches and note durations."}
        </span>         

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
                Stop & change to another file
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}

export default App;

