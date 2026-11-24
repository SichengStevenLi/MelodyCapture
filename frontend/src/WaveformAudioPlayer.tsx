import { useEffect, useMemo, useRef, useState, type MouseEvent, type KeyboardEvent } from "react";
import "./WaveformAudioPlayer.css";

const BAR_COUNT = 96;

type WaveformAudioPlayerProps = {
  file?: File | null;
  /** Existing recording levels: shows the waveform while the microphone is active. */
  levels?: number[];
  recordingSeconds?: number;
  isRecording?: boolean;
};

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function compactWaveform(levels: number[]): number[] {
  if (levels.length <= BAR_COUNT) return levels;

  const result: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const start = Math.floor((i * levels.length) / BAR_COUNT);
    const end = Math.max(start + 1, Math.floor(((i + 1) * levels.length) / BAR_COUNT));
    let maximum = 0;
    for (let j = start; j < end; j++) {
      maximum = Math.max(maximum, levels[j] ?? 0);
    }
    result.push(maximum);
  }
  return result;
}

/** Derive a waveform for imported MP3/WAV files, which have no live recording history. */
async function extractWaveform(file: File): Promise<number[]> {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await file.arrayBuffer());
    const channel = audio.getChannelData(0);
    const values: number[] = [];

    for (let bucket = 0; bucket < BAR_COUNT; bucket++) {
      const start = Math.floor((bucket * channel.length) / BAR_COUNT);
      const end = Math.min(channel.length, Math.floor(((bucket + 1) * channel.length) / BAR_COUNT));
      let sum = 0;
      let samples = 0;
      // Downsample long files so the UI remains responsive.
      const step = Math.max(1, Math.floor((end - start) / 1200));
      for (let i = start; i < end; i += step) {
        const value = channel[i];
        sum += value * value;
        samples += 1;
      }
      values.push(samples ? Math.sqrt(sum / samples) : 0);
    }

    const peak = Math.max(...values, 0.01);
    return values.map((value) => Math.min(1, Math.max(0.03, (value / peak) * 0.9)));
  } finally {
    await context.close();
  }
}

/** Shared player used by both the recording preview and the transcription result. */
export default function WaveformAudioPlayer({
  file = null,
  levels,
  recordingSeconds = 0,
  isRecording = false,
}: WaveformAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [decodedLevels, setDecodedLevels] = useState<number[]>([]);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playError, setPlayError] = useState("");

  // Audio element owns actual playback; object URLs are cleaned up on replacement.
  useEffect(() => {
    setDuration(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setPlayError("");
    if (cursorRef.current) cursorRef.current.style.left = "0%";

    if (!file) {
      setSrc(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Only imported files need waveform extraction; live recordings already have levels.
  useEffect(() => {
    let active = true;
    if (!file || (levels && levels.length)) {
      return;
    }
    void extractWaveform(file)
      .then((result) => { if (active) setDecodedLevels(result); })
      .catch(() => { if (active) setDecodedLevels([]); });
    return () => { active = false; };
  }, [file, levels]);

  const waveform = useMemo(
    () => compactWaveform(levels && levels.length ? levels : file ? decodedLevels : []),
    [levels, file, decodedLevels],
  );
  const canPlay = !!file && !!src;
  const shownTime = canPlay ? currentTime : recordingSeconds;
  const shownDuration = canPlay ? duration || recordingSeconds : recordingSeconds;
  const denominator = canPlay ? Math.max(1, waveform.length) : BAR_COUNT;

  function updateCursor(time: number, length: number) {
    const fraction = length > 0 ? Math.max(0, Math.min(1, time / length)) : 0;
    if (cursorRef.current) cursorRef.current.style.left = `${fraction * 100}%`;
    setCurrentTime(time);
  }

  // Smoothly follow playback on animation frames, rather than audio timeupdate events.
  useEffect(() => {
    if (!isPlaying) return;
    let frame = 0;
    let lastLabel = 0;

    function animate(timestamp: number) {
      const audio = audioRef.current;
      if (!audio) return;
      const length = Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : duration;
      const fraction = length > 0 ? Math.max(0, Math.min(1, audio.currentTime / length)) : 0;
      if (cursorRef.current) cursorRef.current.style.left = `${fraction * 100}%`;
      if (timestamp - lastLabel > 100) {
        setCurrentTime(audio.currentTime);
        lastLabel = timestamp;
      }
      frame = requestAnimationFrame(animate);
    }

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, duration]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !canPlay) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setPlayError("This audio file could not be played in this browser.");
    }
  }

  function seekTo(fraction: number) {
    const audio = audioRef.current;
    if (!audio || !canPlay) return;
    const length = Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration
      : duration;
    if (!length) return;
    const time = Math.max(0, Math.min(1, fraction)) * length;
    audio.currentTime = time;
    updateCursor(time, length);
    // Intentionally do NOT play or pause: preserve whichever state the user chose.
  }

  function handleSeek(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) return; // Keyboard presses use left/right instead.
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    seekTo((event.clientX - bounds.left) / bounds.width);
  }

  function handleSeekKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const audio = audioRef.current;
    if (!audio) return;
    const length = Number.isFinite(audio.duration) ? audio.duration : duration;
    seekTo(length ? (audio.currentTime + (event.key === "ArrowRight" ? 5 : -5)) / length : 0);
  }

  return (
    <div className="mc-shared-player">
      <div className="mc-timeline-row">
        <div className="mc-player-controls">
          <button
            type="button"
            className="mc-icon-control mc-icon-control--primary"
            onClick={() => void togglePlayback()}
            disabled={!canPlay}
            aria-label={isPlaying ? "Pause playback" : "Play audio"}
            title={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 5.5L19 12L8 18.5Z" />
              </svg>
            )}
          </button>
          <div className="mc-time-display" aria-live="off">
            <span className="mc-current-time">{formatTime(shownTime)}</span>
            <span>/</span>
            <span>{formatTime(shownDuration)}</span>
          </div>
        </div>
        <button
          type="button"
          className="mc-waveform-surface"
          disabled={!canPlay}
          onClick={handleSeek}
          onKeyDown={handleSeekKey}
          aria-label={canPlay ? `Seek audio. ${formatTime(currentTime)} of ${formatTime(shownDuration)}` : isRecording ? "Recording waveform" : "Empty audio waveform"}
        >
          <svg viewBox="0 0 960 100" preserveAspectRatio="none" aria-hidden="true">
            <line className="mc-wave-baseline" x1="0" x2="960" y1="50" y2="50" />
            {waveform.map((level, index) => {
              const x = ((index + 0.5) / denominator) * 960;
              const height = Math.max(2, Math.min(44, level * 44));
              return (
                <line key={index} className="mc-wave-bar" x1={x} x2={x} y1={50 - height} y2={50 + height} />
              );
            })}
          </svg>
          {canPlay && <span ref={cursorRef} className="mc-wave-playhead" style={{ left: "0%" }} aria-hidden="true" />}
        </button>
      </div>
      {playError && <p className="mc-player-error" role="alert">{playError}</p>}
      <audio
        ref={audioRef}
        className="mc-hidden-audio"
        src={src ?? undefined}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const length = event.currentTarget.duration;
          if (Number.isFinite(length) && length > 0) setDuration(length);
        }}
        onDurationChange={(event) => {
          const length = event.currentTarget.duration;
          if (Number.isFinite(length) && length > 0) setDuration(length);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={(event) => {
          setIsPlaying(false);
          const audio = event.currentTarget;
          updateCursor(audio.currentTime, audio.duration || duration);
        }}
        onTimeUpdate={(event) => {
          if (!isPlaying) {
            const audio = event.currentTarget;
            updateCursor(audio.currentTime, audio.duration || duration);
          }
        }}
        onEnded={(event) => {
          setIsPlaying(false);
          const audio = event.currentTarget;
          updateCursor(audio.currentTime, audio.duration || duration);
        }}
      />
    </div>
  );
}
