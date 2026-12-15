import { factRows, hasFacts } from './recipes.js'

/**
 * One recipe as a printable, letter-size PDF (Lee, Dec 14: "a print button on each recipe").
 * Big print for older eyes: the picture, servings and time, ingredients with amounts, numbered steps, and the
 * Nutrition Facts per serving. Built-in Helvetica only, so text is plain ASCII (½ becomes 1/2, and so on).
 * The PDF library loads only when Print is tapped.
 */
const FRACTIONS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5' }
export const pdfText = (s) => String(s ?? '')
  .replace(/(\d)([½⅓⅔¼¾⅛⅜⅝⅞⅕])/g, '$1 $2')
  .replace(/[½⅓⅔¼¾⅛⅜⅝⅞⅕]/g, (c) => FRACTIONS[c])
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/°/g, ' degrees ').replace(/…/g, '...')
  .replace(/[  ]/g, ' ')
  .replace(/[^\x20-\x7E]/g, '').replace(/ {2,}/g, ' ').trim()

/** The recipe picture as a JPEG data URL (jsPDF can't read WEBP everywhere), or null if it can't load. */
async function photoJpeg(src) {
  if (!src) return null
  try {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src })
    const w = Math.min(1200, img.naturalWidth || 1200)
    const h = Math.round(w * (img.naturalHeight / img.naturalWidth || 2 / 3))
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    c.getContext('2d').drawImage(img, 0, 0, w, h)
    return { data: c.toDataURL('image/jpeg', 0.85), ratio: h / w }
  } catch {
    return null
  }
}

/** Builds the recipe PDF and returns it as a File (nothing is saved yet). */
export async function makeRecipePdf(r, photo) {
  const [{ jsPDF }, pic] = await Promise.all([import('jspdf'), photoJpeg(photo?.src)])
  const M = 54, W = 612, H = 792, width = W - 2 * M // letter size, 0.75-inch margins
  // Laid out twice: first without the picture, to see how much room is left, so a normal recipe fits on one sheet.
  const layout = (picH) => {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const brand = [47, 74, 58]
  let y = M

  doc.setProperties({ title: pdfText(r.title), subject: 'Recipe', creator: 'BP Diary' })
  const room = (need) => { if (y + need > H - M) { doc.addPage(); y = M } }
  const para = (text, size = 13, style = 'normal', gap = 4, indent = 0) => {
    doc.setFont('helvetica', style).setFontSize(size).setTextColor(30)
    const lines = doc.splitTextToSize(pdfText(text), width - indent)
    for (const line of lines) {
      room(size * 1.35)
      doc.text(line, M + indent, y + size)
      y += size * 1.35
    }
    y += gap
  }
  const heading = (text) => {
    room(40)
    y += 8
    doc.setFont('helvetica', 'bold').setFontSize(17).setTextColor(...brand)
    doc.text(pdfText(text), M, y + 17)
    y += 26
  }

  // Title and the basics
  doc.setFont('helvetica', 'bold').setFontSize(24).setTextColor(...brand)
  const title = doc.splitTextToSize(pdfText(r.title), width)
  doc.text(title, M, y + 24)
  y += title.length * 30 + 4
  const basics = [`Serves ${r.servings}`, `${r.minutes} minutes`, r.sodiumMg != null ? `${r.sodiumMg} mg sodium per serving` : ''].filter(Boolean).join('   |   ')
  para(basics, 13, 'normal', 2)
  if (r.summary) para(r.summary, 13, 'italic', 6)

  // The picture, if there is one (about a third of the page at most)
  if (pic && picH > 0) {
    const ph = picH
    const pw = ph / pic.ratio
    room(ph + 10)
    doc.addImage(pic.data, 'JPEG', M, y, pw, ph)
    y += ph + 12
  }

  heading('Ingredients')
  for (const i of r.ingredients || []) para(`[  ]  ${[i.amount, i.item].filter(Boolean).join(' ')}`, 14, 'normal', 2)

  heading('How to cook it')
  ;(r.steps || []).forEach((s, n) => {
    doc.setFont('helvetica', 'bold').setFontSize(14).setTextColor(...brand)
    room(20)
    doc.text(`${n + 1}.`, M, y + 14)
    para(s, 14, 'normal', 6, 24)
  })

  if (hasFacts(r)) {
    // Two columns of label + amount, kept together with its heading
    const rows = factRows(r).filter((x) => !x.hide)
    const half = Math.ceil(rows.length / 2)
    room(34 + half * 18)
    heading('Nutrition Facts (estimated, per serving)')
    const colW = width / 2
    rows.forEach((x, n) => {
      const col = n < half ? 0 : 1
      const row = n < half ? n : n - half
      const yy = y + row * 18 + 12
      doc.setFont('helvetica', x.indent ? 'normal' : 'bold').setFontSize(12).setTextColor(30)
      doc.text(pdfText(x.label), M + col * colW + (x.indent ? 12 : 0), yy)
      if (x.value) doc.setFont('helvetica', 'normal').text(pdfText(x.value), M + col * colW + colW - 24, yy, { align: 'right' })
    })
    y += half * 18 + 6
  }

  return { doc, y }
  }
  const plain = layout(0)
  const spare = plain.doc.getNumberOfPages() === 1 ? H - M - 24 - plain.y - 12 : 220
  // Room for at least a 110-pt picture on page 1: shrink it to fit. Long recipes run to 2 pages anyway: full picture.
  const picH = !pic ? 0 : spare >= 110 ? Math.min(width * pic.ratio, 220, spare) : Math.min(width * pic.ratio, 220)
  const { doc } = pic && picH ? layout(picH) : plain
  // Footer on every page
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110)
    doc.text(pdfText(`From BP Diary. Amounts and nutrition are estimates; check with your doctor or dietitian before changing your diet.${pages > 1 ? `   Page ${p} of ${pages}` : ''}`), M, H - 30, { maxWidth: width })
  }

  const name = `${pdfText(r.title).replace(/[^A-Za-z0-9 -]/g, '').trim().slice(0, 60) || 'Recipe'}.pdf`
  return new File([doc.output('blob')], name, { type: 'application/pdf' })
}
