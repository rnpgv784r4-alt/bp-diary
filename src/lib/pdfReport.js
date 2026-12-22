import { doctorsOf, typeLabel } from './doctors.js'
import { medLine, medsOf } from './meds.js'
import { CATEGORIES, CATEGORY_ORDER } from './bpCategories.js'
import { dayKey, fmtDate, fmtTime } from './dates.js'
import { readingLine, rowFor } from './summaryText.js'

/**
 * Builds a clean, letter-size PDF from the stored readings and downloads it.
 * Uses only the built-in Helvetica font and plain ASCII text so it opens
 * cleanly in Epic MyChart, Cerner/Oracle Health, Meditech and any PDF viewer.
 * The PDF libraries load only when this button is tapped.
 */
/** Load the PDF libraries ahead of time so the button responds instantly (keeps the tap "fresh" for sharing). */
export const preloadPdf = () => Promise.all([import('jspdf'), import('jspdf-autotable')]).catch(() => {})

/** Builds the report and returns it as a File (nothing is saved yet). */
export async function makePdfReport(data, settings) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const autoTable = autoTableMod.default || autoTableMod.autoTable

  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const M = 54 // 0.75 inch margins
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const brand = [31, 58, 95]
  const ascii = (s) => String(s).replace(/[^\x20-\x7E]/g, '').trim()

  doc.setProperties({
    title: 'Home Blood Pressure Log',
    subject: 'Home self-monitored blood pressure readings',
    creator: 'My BP Diary',
  })

  // ---- Header
  let y = M
  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(...brand)
  doc.text('Home Blood Pressure Log', M, y + 6)
  y += 28
  doc.setFont('helvetica', 'normal').setFontSize(10.5).setTextColor(40)
  const meta = [
    settings.name && `Patient: ${ascii(settings.name)}`,
    `Date range: ${fmtDate(data.from)} - ${fmtDate(data.to)}`,
    `Generated: ${fmtDate(new Date())} at ${fmtTime(new Date())}`,
    settings.doctorName && `Prepared for: ${ascii(settings.doctorName)}`,
  ].filter(Boolean)
  doc.text(meta.join('     '), M, y, { maxWidth: W - 2 * M })
  y += meta.join('     ').length > 110 ? 30 : 16
  const team = doctorsOf(settings).map((d) => `${typeLabel(d)}: ${d.name || '-'}${d.phone ? ` (${d.phone})` : ''}`)
  if (team.length) {
    const lines = doc.splitTextToSize(ascii(`Care team: ${team.join('   |   ')}`), W - 2 * M)
    doc.text(lines, M, y)
    y += lines.length * 13 + 3
  }
  const meds = medsOf(settings).map(medLine)
  if (meds.length) {
    const lines = doc.splitTextToSize(ascii(`Medications: ${meds.join('   |   ')}`), W - 2 * M)
    doc.text(lines, M, y)
    y += lines.length * 13 + 3
  }
  doc.setDrawColor(...brand).setLineWidth(1.5).line(M, y, W - M, y)
  y += 16

  // ---- At-a-glance summary box
  const boxH = 124
  doc.setFillColor(243, 246, 251).setDrawColor(185, 198, 218).setLineWidth(1)
  doc.roundedRect(M, y, W - 2 * M, boxH, 6, 6, 'FD')
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...brand)
  doc.text(`AT A GLANCE   (${data.list.length} readings over ${data.dayCount} days)`, M + 14, y + 20)

  const cells = [
    ['Overall average', data.overall ? `${data.overall} mmHg` : '-'],
    ['Morning average', data.morning ? `${data.morning} mmHg` : '-'],
    ['Evening average', data.evening ? `${data.evening} mmHg` : '-'],
    ['Average pulse', data.pulse ? `${data.pulse} bpm` : '-'],
    ['Highest reading', readingLine(data.highest)],
    ['Lowest reading', readingLine(data.lowest)],
  ]
  const colW = (W - 2 * M - 28) / 3
  cells.forEach(([label, value], i) => {
    const cx = M + 14 + (i % 3) * colW
    const cy = y + 42 + Math.floor(i / 3) * 42
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90)
    doc.text(label.toUpperCase(), cx, cy)
    doc.setFont('helvetica', 'bold').setFontSize(i < 4 ? 15 : 11).setTextColor(20)
    doc.text(value, cx, cy + 17, { maxWidth: colW - 8 })
  })
  y += boxH + 18

  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(40)
  const catLine =
    'Readings by AHA category:  ' +
    CATEGORY_ORDER.filter((c) => data.counts[c]).map((c) => `${CATEGORIES[c].pdfLabel}: ${data.counts[c]}`).join('   |   ')
  doc.text(catLine, M, y, { maxWidth: W - 2 * M })
  y += 14
  if (data.exercise) {
    doc.text(ascii(`Exercise logged:  ${data.exercise}`), M, y, { maxWidth: W - 2 * M })
    y += 14
  }

  // ---- Chronological log
  const rows = data.list.map(rowFor)
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M, bottom: M + 20 },
    head: [['Date', 'Time', 'AM/PM', 'Systolic', 'Diastolic', 'Pulse', 'AHA Category', 'Notes']],
    body: rows.map((r) => [r.date, r.time, r.session === 'Morning' ? 'AM' : 'PM', r.sys, r.dia, r.pulse, r.cat, r.tags]),
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 4, textColor: 20, lineColor: [200, 200, 200], lineWidth: 0.5 },
    headStyles: { fillColor: brand, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 250, 250] },
    columnStyles: {
      3: { halign: 'center', fontStyle: 'bold' },
      4: { halign: 'center', fontStyle: 'bold' },
      5: { halign: 'center' },
      7: { cellWidth: 92 },
    },
    didParseCell: (hook) => {
      if (hook.section === 'body' && hook.column.index === 6) {
        hook.cell.styles.fillColor = CATEGORIES[rows[hook.row.index].catKey].pdfFill
        hook.cell.styles.fontStyle = 'bold'
      }
    },
  })

  // ---- Footer on every page
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setDrawColor(200).setLineWidth(0.5).line(M, H - M + 2, W - M, H - M + 2)
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100)
    doc.text(
      'Home self-monitored readings recorded by the patient with a personal blood pressure monitor. ' +
        'Categories follow American Heart Association (AHA) ranges. For review by a clinician; not a diagnosis.',
      M,
      H - M + 14,
      { maxWidth: W - 2 * M - 60 },
    )
    doc.text(`Page ${p} of ${pages}`, W - M, H - M + 14, { align: 'right' })
  }

  const who = settings.name ? `_${ascii(settings.name).replace(/[^A-Za-z0-9]+/g, '-')}` : ''
  const name = `BP-Log${who}_${dayKey()}.pdf`
  return new File([doc.output('blob')], name, { type: 'application/pdf' })
}
