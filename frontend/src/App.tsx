import { useEffect, useRef, useState } from 'react'
import { ScorePreview } from './ScorePreview'
import { PdfDownload } from './PdfDownload'
import './App.css'

type Note = { midi: number; name: string; onset_s: number; duration_s: number; quarter_length: number }
type Transcription = { tempo_bpm: number; notes: Note[]; musicxml: string; processing_ms: number }

function AudioPlayer({ file }: { file: File }) {
  const player = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const next = URL.createObjectURL(file)
    const audio = player.current
    if (audio) audio.src = next
    return () => {
      if (audio) { audio.pause(); audio.removeAttribute('src') }
      URL.revokeObjectURL(next)
    }
  }, [file])
  return <audio ref={player} controls aria-label="Original audio" />
}

function download(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function App() {
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<Transcription | null>(null)
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!busy) return
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [busy])

  function selectFile(next: File | null) {
    setResult(null)
    setError('')
    setFile(null)
    if (!next) return
    if (!/\.(mp3|wav)$/i.test(next.name)) return setError('Choose an MP3 or WAV file.')
    if (!next.size) return setError('This file is empty. Choose another recording.')
    if (next.size > 10 * 1024 * 1024) return setError('Choose a file smaller than 10 MiB.')
    setFile(next)
  }

  async function transcribe() {
    if (!file || request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setElapsed(0)
    setError('')
    setResult(null)
    const body = new FormData()
    body.append('file', file)
    try {
      const response = await fetch('/api/transcribe', { method: 'POST', body, signal: controller.signal })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(typeof data?.detail === 'string' ? data.detail : `Transcription failed (${response.status}). Check that the backend is running on port 8000.`)
      if (!data || typeof data.musicxml !== 'string' || !Array.isArray(data.notes)) throw new Error('The backend returned an unexpected response.')
      if (request.current === controller) setResult(data)
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof TypeError ? 'Cannot reach the backend. Start the API on port 8000, then retry.' : cause instanceof Error ? cause.message : 'Transcription failed. Please retry.')
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }

  const stem = file?.name.replace(/\.[^.]+$/, '') || 'transcription'
  return <main className="page"><section className="content">
    <header><p className="eyebrow">AUDIO → SHEET MUSIC</p><h1>MelodyCapture</h1><p className="subtitle">Turn your recording into a score you can explore and download.</p></header>
    <section className="panel" aria-label="Upload recording">
      <label className="upload-box"><strong>Choose your recording</strong><span>MP3 or WAV · up to 10 MiB</span><input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" disabled={busy} onChange={e => selectFile(e.target.files?.[0] ?? null)} /></label>
      <p className="hint">The current engine works best with a single melody. Piano chords may not transcribe accurately.</p>
      {file && <div className="audio-section"><p className="filename">{file.name}</p><AudioPlayer file={file} /></div>}
      <div className="actions"><button disabled={!file || busy} onClick={transcribe}>{busy ? 'Transcribing…' : result ? 'Transcribe again' : 'Transcribe audio'}</button>
      {busy && <button className="secondary" onClick={() => { request.current?.abort(); request.current = null; setBusy(false); setError('Stopped waiting. The backend may finish processing this recording.'); }}>Stop waiting</button>}</div>
      {busy && <p role="status">Analyzing pitches and rhythm · {elapsed}s elapsed. Longer recordings can take several minutes.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
    {result && <section className="panel results" aria-label="Transcription result"><h2>Transcription complete</h2><p role="status">{result.notes.length} notes · {result.tempo_bpm} BPM · {(result.processing_ms / 1000).toFixed(1)}s processing</p>
      <ScorePreview musicxml={result.musicxml} />
      <div className="actions"><PdfDownload key={result.musicxml} musicxml={result.musicxml} filename={stem} /><button onClick={() => download(result.musicxml, `${stem}.musicxml`, 'application/vnd.recordare.musicxml+xml')}>Download MusicXML</button><button className="secondary" onClick={() => download(JSON.stringify(result, null, 2), `${stem}.json`, 'application/json')}>Download JSON</button></div>
      <p className="hint">Open MusicXML in a notation editor to inspect, edit, or print the full score.</p>
      <details><summary>Detected notes (first 100)</summary><div className="table-scroll"><table><thead><tr><th>Note</th><th>MIDI</th><th>Start (s)</th><th>Duration (s)</th></tr></thead><tbody>{result.notes.slice(0, 100).map((note, i) => <tr key={i}><td>{note.name}</td><td>{note.midi}</td><td>{note.onset_s.toFixed(3)}</td><td>{note.duration_s.toFixed(3)}</td></tr>)}</tbody></table></div></details>
    </section>}
  </section></main>
}
