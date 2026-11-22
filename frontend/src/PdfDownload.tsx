import { useRef, useState } from 'react'

export function PdfDownload({ musicxml, filename }: { musicxml: string; filename: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const exporting = useRef(false)

  async function download() {
    if (exporting.current) return
    exporting.current = true
    setBusy(true)
    setError('')
    try {
      const { downloadScorePdf } = await import('./scorePdf')
      await downloadScorePdf(musicxml, filename)
    } catch {
      setError('PDF export failed. Please retry or download MusicXML.')
    } finally {
      exporting.current = false
      setBusy(false)
    }
  }

  return <div><button onClick={download} disabled={busy}>{busy ? 'Preparing PDF…' : 'Download PDF'}</button>{error && <p className="error" role="alert">{error}</p>}</div>
}
