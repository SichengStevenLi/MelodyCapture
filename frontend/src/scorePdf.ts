import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { jsPDF } from 'jspdf'
import 'svg2pdf.js'

/** Render the entire score separately so preview limits never truncate exports. */
export async function downloadScorePdf(musicxml: string, filename: string) {
  const surface = document.createElement('div')
  surface.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:white;color:black;pointer-events:none;'
  surface.setAttribute('aria-hidden', 'true')
  document.body.append(surface)
  const score = new OpenSheetMusicDisplay(surface, {
    autoResize: false,
    backend: 'svg',
    pageFormat: 'A4_P',
    drawTitle: false,
    drawComposer: false,
  })
  try {
    await score.load(musicxml)
    score.render()
    const pages = surface.querySelectorAll('svg')
    if (!pages.length) throw new Error('No score pages rendered')
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true })
    pdf.setProperties({ title: filename, creator: 'MelodyCapture' })
    for (const [index, page] of Array.from(pages).entries()) {
      if (index) pdf.addPage()
      await pdf.svg(page, { x: 0, y: 0, width: 210, height: 297 })
    }
    pdf.save(`${filename}.pdf`)
  } finally {
    score.clear()
    surface.remove()
  }
}
