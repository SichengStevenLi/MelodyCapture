import { useEffect, useRef, useState } from 'react'

export function ScorePreview({ musicxml }: { musicxml: string }) {
  const container = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState('Preparing score preview…')
  useEffect(() => {
    const target = container.current
    if (!target) return
    let disposed = false
    target.replaceChildren()
    const surface = document.createElement('div')
    target.append(surface)
    setStatus('Preparing score preview…')
    async function render() {
      try {
        const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay')
        if (disposed) return
        const score = new OpenSheetMusicDisplay(surface, { autoResize: false, backend: 'svg', drawTitle: false, drawComposer: false, drawUpToMeasureNumber: 12 })
        await score.load(musicxml)
        if (disposed) return
        score.render()
        setStatus('Preview: up to the first 12 measures. Download MusicXML for the complete score.')
      } catch {
        if (!disposed) setStatus('Score preview could not be rendered. You can still download the MusicXML below.')
      }
    }
    void render()
    return () => { disposed = true; surface.remove() }
  }, [musicxml])
  return <><p className="hint" role="status">{status}</p><div className="score-scroll"><div ref={container} className="score" aria-label="Sheet music preview" /></div></>
}
