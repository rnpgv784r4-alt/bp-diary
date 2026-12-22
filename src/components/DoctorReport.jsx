import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CATEGORIES, CATEGORY_ORDER } from '../lib/bpCategories.js'
import { fmtDate } from '../lib/dates.js'
import { makePdfReport, preloadPdf } from '../lib/pdfReport.js'
import { doctorsOf, typeLabel } from '../lib/doctors.js'
import { medLine, medsOf } from '../lib/meds.js'
import { copyText, deliverPdf, isTouchPhone } from '../lib/share.js'
import { RANGES, buildReportData, buildSummaryText, readingLine, rowFor } from '../lib/summaryText.js'
import { btnPrimary, btnSecondary, card } from './ui.js'
import { ChevronIcon } from './Icons.jsx'

/** Paper version used by the Print button (hidden on screen). */
function PrintReport({ data, settings }) {
  if (data.empty) return null
  return (
    <div className="hidden text-[11pt] text-black print:block">
      <h1 className="mb-1 text-[18pt] font-bold">Home Blood Pressure Log</h1>
      <p className="m-0">
        {settings.name && <>Patient: {settings.name} · </>}
        {fmtDate(data.from)} to {fmtDate(data.to)} · Generated {fmtDate(new Date())}
        {settings.doctorName && <> · Prepared for {settings.doctorName}</>}
      </p>
      {doctorsOf(settings).length > 0 && (
        <p className="m-0">Care team: {doctorsOf(settings).map((d) => `${typeLabel(d)}: ${d.name || '-'}${d.phone ? ` (${d.phone})` : ''}`).join(' · ')}</p>
      )}
      {medsOf(settings).length > 0 && (
        <p className="m-0">Medications: {medsOf(settings).map(medLine).join(' · ')}</p>
      )}
      <div className="my-3 grid grid-cols-3 gap-2 border border-black p-3">
        <div><b>Overall avg:</b> {data.overall} mmHg</div>
        <div><b>Morning avg:</b> {data.morning ?? '-'}</div>
        <div><b>Evening avg:</b> {data.evening ?? '-'}</div>
        <div><b>Avg pulse:</b> {data.pulse ? `${data.pulse} bpm` : '-'}</div>
        <div><b>Highest:</b> {readingLine(data.highest)}</div>
        <div><b>Lowest:</b> {readingLine(data.lowest)}</div>
      </div>
      {data.exercise && <p className="m-0 mb-3"><b>Exercise logged:</b> {data.exercise}</p>}
      <table className="w-full border-collapse text-[10pt]">
        <thead>
          <tr>{['Date', 'Time', 'AM/PM', 'Systolic', 'Diastolic', 'Pulse', 'AHA Category', 'Notes'].map((h) => (
            <th key={h} className="border border-[#555] bg-[#eee] px-1.5 py-1 text-left">{h}</th>))}</tr>
        </thead>
        <tbody>
          {data.list.map(rowFor).map((r, i) => (
            <tr key={i} className="break-inside-avoid">
              {[r.date, r.time, r.session === 'Morning' ? 'AM' : 'PM', r.sys, r.dia, r.pulse, r.cat, r.tags].map((v, j) => (
                <td key={j} className="border border-[#555] px-1.5 py-1">{v}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[9pt]">
        Home self-monitored readings recorded by the patient with a personal blood pressure monitor.
        Categories follow American Heart Association ranges. Not a diagnosis.
      </p>
    </div>
  )
}

export default function DoctorReport({ readings, settings, toast, doctorsSlot, jumpOnOpen, onJumped }) {
  const [days, setDays] = useState(30)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(null) // a finished PDF waiting for a second tap
  const data = useMemo(() => buildReportData(readings, days, settings.exercise), [readings, days, settings.exercise])

  useEffect(() => { preloadPdf() }, [])
  useEffect(() => { setReady(null) }, [days, readings])

  const done = (how) => {
    if (how === 'shared') toast('PDF shared')
    else if (how === 'downloaded') toast('PDF saved to your Downloads')
    else if (how === 'opened') toast('PDF opened. Use the Share button to save or send it.')
  }

  async function send(file) {
    try {
      done(await deliverPdf(file))
      setReady(null)
    } catch (e) {
      if (e?.name === 'NotAllowedError') setReady(file) // the phone wants a fresh tap: show "Share PDF now"
      else { console.error(e); toast('Sorry, the PDF couldn’t be shared. Please try again.') }
    }
  }

  async function pdf() {
    setBusy(true)
    try {
      const file = await makePdfReport(data, settings)
      await send(file)
    } catch (e) {
      console.error(e)
      toast('Sorry, the PDF couldn’t be made. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  /* Print (Lee, Dec 12: "the print button doesn't work"). A Home Screen app on a phone ignores the web's print
     command, so on phones the same PDF goes to the share sheet, which has Print. Computers print as before. */
  async function printIt() {
    if (isTouchPhone()) {
      toast('In the menu that opens, choose Print.')
      await pdf()
    } else window.print()
  }

  async function copy() {
    toast((await copyText(buildSummaryText(data, settings))) ? 'Summary copied. Paste it into your portal message.' : 'Couldn’t copy. Please try again.')
  }

  const exportRef = useRef(null)
  const helpRef = useRef(null)
  const jumpToExport = (instant) => {
    if (helpRef.current) helpRef.current.open = true // show the MyChart steps under the PDF button
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    exportRef.current?.scrollIntoView({ behavior: reduce || instant ? 'auto' : 'smooth', block: 'start' })
  }
  // "Report for the doctor" from Today's Share menu opens right at the PDF, Copy and Print buttons (Lee, Dec 12)
  useEffect(() => {
    if (!jumpOnOpen) return undefined
    const id = requestAnimationFrame(() => requestAnimationFrame(() => { jumpToExport(true); onJumped?.() }))
    return () => cancelAnimationFrame(id)
  }, [jumpOnOpen])

  return (
    <section aria-labelledby="doc-h">
      <h1 id="doc-h" tabIndex={-1} className="sr-only">Doctor Report</h1>{/* no visible page title (Lee, Dec 10) */}
      {/* Tap the intro to jump straight down to the PDF and the MyChart steps, past the doctor and medication cards (Lee, Dec 11) */}
      <button type="button" onClick={jumpToExport}
        className="intro-sub intro-scrim-deep intro-tap mb-4 block w-full">
        A clean report to upload to MyChart or another patient portal, or to bring to your visit.
        <ChevronIcon size={20} aria-hidden="true" className="ml-1 inline-block rotate-90 align-[-0.2em]" />
      </button>
      {doctorsSlot}

      <div role="group" aria-label="Which readings to include" className="mb-4 grid grid-cols-2 gap-3">
        {RANGES.map((r) => (
          <button key={r.days} type="button" aria-pressed={days === r.days} onClick={() => setDays(r.days)}
            className={`min-h-12 rounded-2xl border-[3px] font-extrabold ${
              days === r.days ? 'border-brand-ink bg-brand text-on-brand' : 'border-line bg-card text-ink'
            }`}>
            {r.label}
          </button>
        ))}
      </div>

      {data.empty ? (
        <div className={`${card} mb-4 text-center text-ink-soft`}>No readings in this time range yet.</div>
      ) : (
        <div className={`${card} card-solid mb-4`}>
          <h2 className="mb-1 text-lg font-extrabold">At a glance</h2>
          <p className="mb-3 text-base text-ink-soft">
            {fmtDate(data.from)} – {fmtDate(data.to)} · {data.list.length} readings
          </p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3">
            {[
              ['Overall average', data.overall],
              ['Average pulse', data.pulse ? `${data.pulse} bpm` : '–'],
              ['☀️ Morning avg', data.morning ?? '–'],
              ['🌙 Evening avg', data.evening ?? '–'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border-2 border-brand-line bg-brand-soft p-3">
                <span className="block text-base font-bold">{k}</span>
                <span className="block whitespace-nowrap text-[min(1.5rem,6.4vw)] font-extrabold tabular-nums">{v}</span>
              </div>
            ))}
          </div>
          <p className="mb-0 mt-3 text-base">
            <b>Highest:</b> {readingLine(data.highest)}<br />
            <b>Lowest:</b> {readingLine(data.lowest)}
          </p>
          <p className="mb-0 mt-2 text-base text-ink-soft">
            {CATEGORY_ORDER.filter((c) => data.counts[c]).map((c) => `${CATEGORIES[c].short}: ${data.counts[c]}`).join(' · ')}
          </p>
          {data.exercise && <p className="mb-0 mt-2 text-base" data-testid="report-exercise"><b>Exercise logged:</b> {data.exercise}</p>}
        </div>
      )}

      <div ref={exportRef} id="doc-export" className="scroll-mt-[calc(1rem+env(safe-area-inset-top))] space-y-3">
        <button type="button" className={btnPrimary} disabled={data.empty || busy} onClick={pdf}>
          {busy ? 'Making your PDF…' : '📄 Download PDF for Patient Portal'}
        </button>
        {ready && (
          <button type="button" className={btnPrimary} onClick={() => send(ready)}>
            Your PDF is ready: tap to save or share
          </button>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={btnSecondary} disabled={data.empty} onClick={copy}>📋 Copy Summary</button>
          <button type="button" className={btnSecondary} disabled={data.empty} onClick={printIt}>🖨️ Print</button>
        </div>
      </div>

      <details ref={helpRef} className="mt-5 rounded-2xl border-2 border-line bg-card p-4 text-base">
        <summary className="cursor-pointer font-extrabold">How to send it through MyChart</summary>
        <ol className="mb-0 mt-2 list-decimal space-y-1 pl-6">
          <li>Tap <b>Download PDF</b> above. It saves to your device&rsquo;s Files or Downloads.</li>
          <li>Open the MyChart app and start a new <b>Message</b> to your doctor&rsquo;s office.</li>
          <li>Tap <b>Attach</b> (📎), choose <b>Files</b> or <b>Browse</b>, and pick the BP-Log PDF.</li>
          <li>Optional: tap <b>Copy Summary</b> here and paste it into the message.</li>
        </ol>
      </details>

      {createPortal(<PrintReport data={data} settings={settings} />, document.body)}
    </section>
  )
}
