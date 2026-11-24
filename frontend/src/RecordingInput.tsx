import { useEffect, useRef, useState } from "react";
import WaveformAudioPlayer from "./WaveformAudioPlayer";
import "./RecordingInput.css";

type RecordingInputProps = {
  onSubmit: (file: File) => void;
};

type RecordingStatus = "idle" | "recording" | "preparing" | "ready";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
// Browser recordings might be MP4/AAC or WebM/Opus; create a WAV that
// the existing MP3/WAV upload workflow can accept.
async function convertToWav(blob: Blob): Promise<Blob> {
  const context = new AudioContext();

  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const sampleRate = 22050;
    const sampleCount = Math.ceil(decoded.duration * sampleRate);

    if (sampleCount <= 0) {
      throw new Error("The recording contains no audio.");
    }

    const offline = new OfflineAudioContext(1, sampleCount, sampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();

    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const data = new DataView(buffer);

    function writeText(offset: number, value: string) {
      for (let i = 0; i < value.length; i++) {
        data.setUint8(offset + i, value.charCodeAt(i));
      }
    }

    writeText(0, "RIFF");
    data.setUint32(4, 36 + samples.length * 2, true);
    writeText(8, "WAVE");
    writeText(12, "fmt ");
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint32(24, sampleRate, true);
    data.setUint32(28, sampleRate * 2, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    writeText(36, "data");
    data.setUint32(40, samples.length * 2, true);

    for (let i = 0; i < samples.length; i++) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      data.setInt16(
        44 + i * 2,
        sample < 0 ? sample * 32768 : sample * 32767,
        true
      );
    }

    return new Blob([buffer], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

function RecordingInput({ onSubmit }: RecordingInputProps) {
  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [waveformLevels, setWaveformLevels] = useState<number[]>([]);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [error, setError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const levelsRef = useRef<number[]>([]);
  const startedAtRef = useRef(0);
  const mountedRef = useRef(true);

  function releaseMicrophone() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    analyserRef.current = null;

    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => {});
    }
  }

  function returnHome() {
    setRecordedFile(null);
    setSelectedFile(null);
    setStatus("idle");
    setWaveformLevels([]);
    levelsRef.current = [];
    chunksRef.current = [];
    setRecordingSeconds(0);
    setError("");
  }

  async function startRecording() {
    setStatus("preparing");
    setError("");
    setWaveformLevels([]);
    levelsRef.current = [];
    chunksRef.current = [];
    setRecordingSeconds(0);

    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Microphone recording requires HTTPS and a supported browser.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();

      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      analyserRef.current = analyser;

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onerror = () => {
        if (mountedRef.current) {
          setError("The recording stopped unexpectedly. Please try again.");
          setStatus("idle");
        }
        releaseMicrophone();
      };

      recorder.onstop = async () => {
        releaseMicrophone();
        if (!mountedRef.current) return;

        try {
          const blob = new Blob(chunksRef.current, {
            type: recorder.mimeType || chunksRef.current[0]?.type || "",
          });
          if (!blob.size) throw new Error("The recording is empty.");

          const wav = await convertToWav(blob);
          if (wav.size > MAX_FILE_SIZE) {
            throw new Error("The recording exceeds the 10 MB limit. Try a shorter take.");
          }
          if (!mountedRef.current) return;

          const file = new File([wav], "melodycapture-recording.wav", {
            type: "audio/wav",
          });
          setRecordedFile(file);
          setStatus("ready");
        } catch (reason) {
          if (!mountedRef.current) return;
          setError(
            reason instanceof Error ? reason.message : "Could not prepare the recording."
          );
          setStatus("idle");
        }
      };

      recorder.start();
      startedAtRef.current = performance.now();
      setStatus("recording");
    } catch (reason) {
      releaseMicrophone();
      setError(reason instanceof Error ? reason.message : "Cannot access your microphone.");
      setStatus("idle");
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;

    const finalDuration = (performance.now() - startedAtRef.current) / 1000;
    setRecordingSeconds(finalDuration);
    setStatus("preparing");
    recorder.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }

  // The recording history accumulates; old bars are never replaced by
  // the microphone's latest waveform as they were in the previous version.
  useEffect(() => {
    if (status !== "recording") return;
    const analyser = analyserRef.current;
    if (!analyser) return;

    const samples = new Uint8Array(analyser.fftSize);
    let frame = 0;
    let lastCapture = 0;
    let lastClockUpdate = 0;

    function tick(timestamp: number) {
      if (!analyser) return;
      if (timestamp - lastCapture >= 85) {
        lastCapture = timestamp;
        analyser.getByteTimeDomainData(samples);
        let power = 0;
        for (let i = 0; i < samples.length; i++) {
          const value = (samples[i] - 128) / 128;
          power += value * value;
        }
        const rms = Math.sqrt(power / samples.length);
        levelsRef.current.push(Math.min(1, rms * 4.5));
        setWaveformLevels([...levelsRef.current]);
      }
      if (timestamp - lastClockUpdate >= 150) {
        lastClockUpdate = timestamp;
        setRecordingSeconds((performance.now() - startedAtRef.current) / 1000);
      }
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const recorder = recorderRef.current;
      if (recorder && recorder.state === "recording") {
        recorder.onstop = null;
        recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const context = contextRef.current;
      if (context && context.state !== "closed") {
        void context.close().catch(() => {});
      }
    };
  }, []);

  function handleFileSelection(file?: File) {
    if (!file) return;
    setError("");
    if (!/\.(mp3|wav)$/i.test(file.name)) {
      setError("Please choose an MP3 or WAV file.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("The maximum file size is 10 MB.");
      return;
    }
    setSelectedFile(file);
  }

  const isComplete = status === "ready";

  return (
    <div className="record-entry mc-record-entry">
      {selectedFile ? (
        <div className="mc-file-selected">
          <h2>File selected</h2>
          <p>{selectedFile.name}</p>
          <button className="mc-primary-button" onClick={() => onSubmit(selectedFile)}>
            Transcribe file
          </button>
          <button className="mc-secondary-button" onClick={returnHome}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          <p className="mc-intro">Record music to be transcribed</p>

          {/* Same waveform player component will be reused on the result screen. */}
          <WaveformAudioPlayer
            file={isComplete ? recordedFile : null}
            levels={waveformLevels}
            recordingSeconds={recordingSeconds}
            isRecording={status === "recording"}
          />

          <div className="mc-action-slot">
            {isComplete ? (
              <div className="mc-finished-actions">
                <button
                  className="mc-primary-button"
                  type="button"
                  onClick={() => recordedFile && onSubmit(recordedFile)}
                >
                  Transcribe
                </button>
                <button className="mc-secondary-button" type="button" onClick={returnHome}>
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={`mc-record-circle${status === "recording" ? " mc-record-circle--active" : ""}`}
                onClick={() => (status === "recording" ? stopRecording() : void startRecording())}
                disabled={status === "preparing"}
                aria-label={status === "recording" ? "Stop recording" : "Start recording"}
              >
                {status === "recording" ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="6" y="6" width="12" height="12" rx="2" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="9" y="2" width="6" height="13" rx="3" />
                    <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
                  </svg>
                )}
              </button>
            )}
          </div>

          <p className="mc-status-hint" aria-live="polite">
            {status === "recording"
              ? "Recording… Tap the button again to stop"
              : status === "preparing"
                ? "Preparing your recording…"
                : status === "ready"
                  ? "Recording complete — preview or transcribe"
                  : "Tap to start recording"}
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,audio/mpeg,audio/wav"
            className="mc-hidden-input"
            onChange={(event) => {
              handleFileSelection(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <button
            type="button"
            className="mc-upload-alternative"
            disabled={status === "recording" || status === "preparing"}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload an MP3/WAV file instead
          </button>
          {error && <p className="mc-error" role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}

export default RecordingInput;
