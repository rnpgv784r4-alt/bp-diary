import Fold from './Fold.jsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { doctorsOf, telHref } from '../lib/doctors.js'
import { MED_FIELDS, blankMed, cleanMed, levelFromDirections, levelText, medLevel, medSummary, medsOf, takeIfLine } from '../lib/meds.js'
import { coverPhoto, photoToJpeg, readLabel } from '../lib/scan.js'
import { CameraIcon, ChevronIcon, PencilIcon, PhoneIcon, PlusIcon } from './Icons.jsx'
import LiveCam from './LiveCam.jsx'
import Sheet from './Sheet.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'

const NOT_SHARING = 'The label reader isn’t available here. You can type the medicine in instead.'

/** Doctor tab: her medicines. Scan a pill bottle, check what was read, then confirm before saving. */
// A long strength ("5000 mcg PER SERVING") wraps inside the card instead of running off it (Lee, Dec 12),
// but a number never splits from its unit ("5000 mcg", "20MEQ").
const keepDoseTogether = (s) => String(s).replace(/(\d)\s+(?=[a-zA-Zµμ%])/g, '$1\u00a0')

/** "13 medications: A, B, C, D + 9 more": the first 4 names, so a long list never fills the screen (Dec 13). */
function MedSummary({ list }) {
  const { count, names, more } = medSummary(list)
  return (
    <>
      {count === 1 ? '1 medication' : `${count} medications`}{names.length > 0 && `: ${names.join(', ')}`}
      {more > 0 && <> <span className="med-more">+&nbsp;{more}&nbsp;more</span></>}
    </>
  )
}

export default function MyMeds({ settings, setSettings, toast, readOnly, who, scanCreds }) {
  const list = medsOf(settings)
  const [editing, setEditing] = useState(null) // { med, scanned, unreadable, photo }
  // Each medicine shows its name and strength; the rest opens with a tap (closed by default).
  const [openMeds, setOpenMeds] = useState(() => new Set())
  const toggleMed = (id) => setOpenMeds((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const [scan, setScan] = useState(null) // { stage: 'cover' | 'reading' | 'fail', message?, photo? }
  const fileRef = useRef(null)

  const save = (med) => {
    const clean = cleanMed(med)
    const next = list.some((m) => m.id === clean.id) ? list.map((m) => (m.id === clean.id ? clean : m)) : [...list, clean]
    setSettings((s) => ({ ...s, meds: next }))
    setEditing(null)
    toast('Medicine saved')
  }
  const remove = (med) => {
    if (!window.confirm(`Remove ${med.name || 'this medicine'} from your list?`)) return
    setSettings((s) => ({ ...s, meds: medsOf(s).filter((m) => m.id !== med.id) }))
    setEditing(null)
    toast('Medicine removed')
  }

  const startScan = () => {
    if (!scanCreds) {
      setScan({ stage: 'fail', message: NOT_SHARING })
      return
    }
    // Straight to the camera (Lee's test with Mom, Dec 7: a tips screen in between made her
    // hold the bottle up to it instead of tapping). The tips now sit under the button.
    setScan(null)
    fileRef.current?.click()
  }

  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same photo can be picked again
    if (!file) return
    setScan({ stage: 'reading' })
    try {
      const jpeg = await photoToJpeg(file)
      // Nothing is sent yet: first she covers anything private.
      setScan({ stage: 'cover', original: jpeg.dataUrl })
    } catch (err) {
      setScan({ stage: 'fail', message: err?.message === 'unreadable photo' ? 'That photo couldn’t be opened. Try taking it again, or type the medicine in.' : (err?.message || 'The label reader had a problem. Try again, or type the medicine in.') })
    }
  }

  // Burns the black marker lines into the picture, then sends only that covered picture.
  const sendScan = async (original, boxes, strokes = []) => {
    let photo = null
    const hid = boxes.length > 0 || strokes.length > 0
    try {
      const covered = await coverPhoto(original, boxes, strokes)
      photo = covered.dataUrl
      setScan({ stage: 'reading', photo, covered: hid })
      const { fields, unreadable, isLabel } = await readLabel({ ...scanCreds, base64: covered.base64 })
      const found = MED_FIELDS.some((f) => String(fields[f.key] || '').trim())
      if (!isLabel || !found) {
        setScan({
          stage: 'fail',
          photo,
          message: 'I couldn’t find a medicine label in that photo. Try again in good light with the label facing the camera, or type it in.',
        })
        return
      }
      setScan(null)
      const missing = MED_FIELDS.filter((f) => !String(fields[f.key] || '').trim()).map((f) => f.key)
      setEditing({
        med: { ...blankMed(), ...cleanMed({ ...fields, id: blankMed().id }) },
        scanned: true,
        covered: hid,
        unreadable: [...new Set([...unreadable, ...missing])],
        photo,
      })
    } catch (err) {
      setScan({ stage: 'fail', photo, message: err?.message || 'The label reader had a problem. Try again, or type the medicine in.' })
    }
  }

  const typeItIn = () => {
    setScan(null)
    setEditing({ med: blankMed(), scanned: false, unreadable: [], photo: null })
  }

  return (
    <Fold id="meds" headingId="meds-h" title={readOnly ? `${who || 'Their'}${who ? '’s' : ''} medications` : 'My medications'}
      summary={list.length === 0 ? (readOnly ? 'None added yet' : 'None added yet. Open to scan a pill bottle') : <MedSummary list={list} />}>
      {list.length === 0 && (
        <p className="m-0 mt-1 text-lg text-ink-soft">
          {readOnly
            ? `${who || 'They'} hasn’t added any medications yet.`
            : 'Take a picture of a pill bottle and the app fills in the details for you to check.'}
        </p>
      )}
      {!readOnly && list.length > 0 && (
        <p className="m-0 mt-1 text-base text-ink-soft">If you share with family, they see these medications too.</p>
      )}

      {/* The scan button comes first, above her list, so it's the first thing she sees (Lee's test with Mom, Dec 7). */}
      {!readOnly && (
        <div className="mt-3 space-y-3">
          {/* Take picture of pill bottle (live view, or the phone's camera when it's off), the tip, then the live camera. */}
          <LiveCam active={!!scanCreds && !scan && !editing} onPick={startScan}
            onShot={(dataUrl) => setScan({ stage: 'cover', original: dataUrl })} />
          <button type="button" onClick={typeItIn} className={btnSecondary}>
            <PlusIcon size={22} /> Type in a medicine
          </button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto}
            aria-hidden="true" tabIndex={-1} data-testid="med-photo" />
        </div>
      )}

      <ul className="m-0 mt-3 list-none space-y-3 p-0">
        {list.map((m) => {
          const tel = telHref(m.pharmacyPhone)
          const hasMore = !!(m.directions || m.prescriber || m.pharmacy || m.rx || m.refills || m.pharmacyPhone)
          const open = openMeds.has(m.id)
          const title = (
            <span className="block text-xl font-extrabold [overflow-wrap:break-word] [hyphens:auto]">
              {m.name ? keepDoseTogether(m.name) : 'Name not added'}{m.strength && <> <span className="font-bold text-ink-soft">{keepDoseTogether(m.strength)}</span></>}
            </span>
          )
          return (
            <li key={m.id} className="rounded-2xl border-2 border-line bg-paper p-3" data-testid="med-item">
              <div className="flex items-start gap-1">
                {hasMore ? (
                  <button type="button" onClick={() => toggleMed(m.id)} aria-expanded={open} aria-controls={`med-more-${m.id}`}
                    className="-my-2 flex min-h-12 min-w-0 flex-1 items-center gap-2 bg-transparent py-2 text-left">
                    <span className="min-w-0 flex-1">
                      {title}
                      <span className="mt-1 flex items-center gap-1 text-base font-bold text-brand-ink">
                        <span className={`inline-flex transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden="true"><ChevronIcon size={18} /></span>
                        <span className="whitespace-nowrap">{open ? 'Less' : 'More details'}</span>
                      </span>
                    </span>
                  </button>
                ) : <div className="min-w-0 flex-1">{title}</div>}
                {!readOnly && (
                  <button type="button" onClick={() => setEditing({ med: m, scanned: false, unreadable: [], photo: null })}
                    aria-label={`Edit ${m.name || 'medicine'}`}
                    className="-mr-2 flex size-12 shrink-0 items-center justify-center text-brand-ink">
                    <PencilIcon size={24} />
                  </button>
                )}
              </div>
              {/* A "take only when high" medicine: a red and white badge, always showing, under More details
                  (Lee, Dec 16). The level is the one typed on the medicine, else the one in its directions. */}
              {medLevel(m) && (
                <p className="m-0 mt-2 rounded-xl bg-cr-bg px-3 py-2 text-lg font-extrabold leading-snug text-white" data-testid="med-takeif">
                  ⚠ Take when BP is {levelText(medLevel(m))}
                </p>
              )}
              {hasMore && open && (
                <div id={`med-more-${m.id}`} data-testid="med-more">
                  {m.directions && <p className="m-0 mt-1 text-lg">{m.directions}</p>}
                  {m.recheckMin && <p className="m-0 mt-1 text-base text-ink-soft">Check again {m.recheckMin} minutes after taking it</p>}
                  {m.prescriber && <p className="m-0 mt-1 text-base text-ink-soft">Prescribed by {m.prescriber}</p>}
                  {(m.pharmacy || m.rx) && (
                    <p className="m-0 text-base text-ink-soft">{[m.pharmacy, m.rx && `Rx ${m.rx}`].filter(Boolean).join(' · ')}</p>
                  )}
                  {m.refills && <p className="m-0 text-base text-ink-soft">Refills: {m.refills}</p>}
                  {m.pharmacyPhone && (
                    tel
                      ? (
                        <a href={tel} aria-label={`Call ${m.pharmacy || 'the pharmacy'} at ${m.pharmacyPhone}`}
                          className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-brand-ink px-3 text-[min(1.15rem,5.2vw)] font-extrabold text-brand-ink transition active:scale-[.98]">
                          <PhoneIcon size={22} />
                          <span className="min-w-0 text-center [overflow-wrap:anywhere]">Call pharmacy <span className="tabular-nums">{m.pharmacyPhone}</span></span>
                        </a>
                      )
                      : <p className="m-0 mt-1 text-lg">{m.pharmacyPhone}</p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>


      {scan?.stage === 'cover' && (
        <CoverSheet original={scan.original} onScan={(boxes, strokes) => sendScan(scan.original, boxes, strokes)}
          onRetake={startScan} onClose={() => setScan(null)} />
      )}

      {scan && scan.stage !== 'cover' && (
        <Sheet title={scan.stage === 'reading' ? 'Reading the label…' : 'Couldn’t read the label'} onClose={() => setScan(null)} labelId="scan-sheet-h">
          {scan.photo && <img src={scan.photo} alt="Your photo of the label" className="mx-auto mb-4 max-h-56 rounded-2xl object-contain" />}
          {scan.stage === 'reading'
            ? (
              <p className="m-0 text-xl" role="status">
                This takes a few seconds.{scan.covered && ' Only this covered picture is sent.'}
              </p>
            )
            : (
              <div className="space-y-3">
                <p className="m-0 text-xl" role="alert">{scan.message}</p>
                {scan.message !== NOT_SHARING && (
                  <button type="button" onClick={startScan} className={btnPrimary}><CameraIcon size={24} /> Take another photo</button>
                )}
                <button type="button" onClick={typeItIn} className={btnSecondary}>Type it in instead</button>
              </div>
            )}
        </Sheet>
      )}

      {editing && (
        <MedSheet {...editing} isNew={!list.some((m) => m.id === editing.med.id)} doctors={doctorsOf(settings)}
          onSave={save} onRemove={remove} onClose={() => setEditing(null)} />
      )}
    </Fold>
  )
}

function MedSheet({ med, isNew, scanned, covered, unreadable, photo, doctors, onSave, onRemove, onClose }) {
  const [m, setM] = useState(med)
  const [step, setStep] = useState('edit') // 'edit' | 'confirm'
  const set = (k) => (e) => setM((x) => ({ ...x, [k]: e.target.value }))
  const flagged = (k) => scanned && unreadable.includes(k) && !String(m[k] || '').trim()
  const ok = String(m.name || '').trim()
  const names = [...new Set(doctors.map((d) => d.name).filter(Boolean))]
  const needed = MED_FIELDS.filter((f) => flagged(f.key))

  if (step === 'confirm') {
    const shown = MED_FIELDS.filter((f) => f.key === 'name' || String(m[f.key] || '').trim())
    return (
      <Sheet title="Does this look right?" onClose={onClose} labelId="med-sheet-h">
        <p className="m-0 mb-3 text-lg">
          {scanned ? 'Compare each line with the label on the bottle.' : 'Please check each line before saving.'}
        </p>
        {photo && <img src={photo} alt="Your photo of the label" className="mx-auto mb-3 max-h-48 rounded-2xl object-contain" />}
        <dl className="m-0 mb-4 space-y-2 rounded-2xl border-2 border-line bg-card p-4">
          {shown.map((f) => (
            <div key={f.key}>
              <dt className="text-base font-bold text-ink-soft">{f.label}</dt>
              <dd className="m-0 text-xl font-extrabold [overflow-wrap:anywhere]">{m[f.key]}</dd>
            </div>
          ))}
          {medLevel(cleanMed(m)) && (
            <div>
              <dt className="text-base font-bold text-ink-soft">Only when blood pressure is high</dt>
              <dd className="m-0 text-xl font-extrabold">{takeIfLine(cleanMed(m))}{cleanMed(m).recheckMin && <>, then check again after {cleanMed(m).recheckMin} minutes</>}</dd>
            </div>
          )}
        </dl>
        <div className="space-y-3">
          <button type="button" className={btnPrimary} onClick={() => onSave(m)}>Yes, it’s right. Save it</button>
          <button type="button" className={btnSecondary} onClick={() => setStep('edit')}>No, let me fix it</button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet title={isNew ? 'Add a medicine' : 'Edit medicine'} onClose={onClose} labelId="med-sheet-h">
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault()
        if (ok) setStep('confirm')
      }}>
        {scanned && needed.length > 0 && (
          <div role="status" data-testid="needs-input" className="rounded-2xl border-4 border-due bg-due-bg p-4 text-due-ink">
            <p className="m-0 text-xl font-extrabold">
              {needed.length === 1 ? '1 box needs your input' : `${needed.length} boxes need your input`}
            </p>
            <p className="m-0 text-lg">
              The scan couldn’t read {needed.length === 1 ? 'this part' : 'these parts'} of the label{covered && ', or you covered it'}:
            </p>
            <ul className="m-0 mt-1 pl-6 text-lg font-bold">
              {needed.map((f) => <li key={f.key}>{f.label}</li>)}
            </ul>
            <p className="m-0 mt-1 text-lg">Type {needed.length === 1 ? 'it' : 'them'} from the bottle, or leave blank if not on the label.</p>
          </div>
        )}
        {scanned && (
          <div className="rounded-2xl bg-sunk p-4">
            <p className="m-0 text-lg font-bold">Filled in from your photo.</p>
            <p className="m-0 text-lg">Check every line against the bottle and fix anything that’s wrong.</p>
          </div>
        )}
        {photo && <img src={photo} alt="Your photo of the label" className="mx-auto max-h-48 rounded-2xl object-contain" />}
        {MED_FIELDS.map((f) => {
          const id = `med-${f.key}`
          const warn = flagged(f.key)
          const cls = `${field} ${warn ? '!border-4 !border-due !bg-due-bg placeholder:font-extrabold placeholder:tracking-wide placeholder:!text-due-ink' : ''}`
          const ph = warn ? 'ADD INFORMATION' : f.placeholder
          return (
            <div key={f.key}>
              <label htmlFor={id} className="mb-1 block text-lg font-extrabold">{f.label}{f.key === 'name' && ' (needed)'}</label>
              {warn && (
                <p id={`${id}-warn`} className="m-0 mb-1 text-base font-bold text-due-ink">
                  {f.key === 'name' ? 'Couldn’t read the name. Please type it from the bottle.' : 'Couldn’t read this. Type it if it’s on the bottle.'}
                </p>
              )}
              {f.long
                ? (
                  <textarea id={id} rows={3} className={`${cls} py-3`} placeholder={ph} maxLength={f.max}
                    value={m[f.key]} onChange={set(f.key)} aria-describedby={warn ? `${id}-warn` : undefined} />
                )
                : (
                  <input id={id} className={cls} placeholder={ph} maxLength={f.max} autoComplete="off"
                    type={f.tel ? 'tel' : 'text'} inputMode={f.tel ? 'tel' : undefined}
                    value={m[f.key]} onChange={set(f.key)} aria-describedby={warn ? `${id}-warn` : undefined} />
                )}
              {f.key === 'prescriber' && names.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2" aria-label="Pick one of your doctors">
                  {names.map((n) => (
                    <button key={n} type="button" onClick={() => setM((x) => ({ ...x, prescriber: n }))}
                      aria-pressed={m.prescriber === n}
                      className={`min-h-12 rounded-2xl border-2 px-3 text-lg font-bold ${m.prescriber === n ? 'border-brand-ink bg-brand text-on-brand' : 'border-line bg-paper text-ink'}`}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        {/* Optional: a medicine the doctor said to take only when the top number gets high (Dec 11).
            The app never suggests a number: it uses only what the doctor wrote. */}
        <fieldset className="m-0 rounded-2xl border-2 border-line bg-sunk p-4">
          <legend className="px-1 text-lg font-extrabold">Only when blood pressure is high?</legend>
          <p className="m-0 mb-3 text-base text-ink-soft">Fill this in only if your doctor said to take this medicine when your top number reaches a certain level. Leave it blank for everyday medicines.</p>
          <label htmlFor="med-takeif" className="mb-1 block text-lg font-extrabold">Take when the top number is at or above</label>
          <input id="med-takeif" className={field} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="e.g. 170"
            value={m.takeIfSys ?? ''} onChange={(e) => setM((x) => ({ ...x, takeIfSys: e.target.value.replace(/\D/g, '') }))} />
          {String(m.takeIfSys ?? '') !== '' && !cleanMed(m).takeIfSys && (
            <p className="m-0 mt-1 text-base font-bold text-due-ink">Type a top number between 100 and 250.</p>
          )}
          {/* Read from the directions when the box is empty (Dec 16) */}
          {String(m.takeIfSys ?? '') === '' && levelFromDirections(m.directions) && (
            <p className="m-0 mt-1 text-base font-bold text-crisis" data-testid="med-takeif-from-directions">
              From the directions: take when the top number is {levelText(levelFromDirections(m.directions))}. Leave this blank to use that.
            </p>
          )}
          <label htmlFor="med-recheck" className="mb-1 mt-3 block text-lg font-extrabold">Check again after (minutes)</label>
          <input id="med-recheck" className={field} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3} placeholder="e.g. 60"
            value={m.recheckMin ?? ''} onChange={(e) => setM((x) => ({ ...x, recheckMin: e.target.value.replace(/\D/g, '') }))} />
        </fieldset>
        <button type="submit" className={btnPrimary} disabled={!ok}>Next: check it</button>
        {!isNew && (
          <button type="button" onClick={() => onRemove(m)} className="min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
            Remove this medicine
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** Clamp a fraction to the photo. */
const clamp = (v) => Math.min(1, Math.max(0, v))
const ZOOM_MAX = 4 // the zoom slider goes from 100% to 400%
const TIP_UP = 80 // the marker's tip sits this many screen pixels above her finger, so the finger never hides it
const AIM_MS = 3000 // after she touches the photo, she gets this long to put the tip in place before it starts drawing
const MIN_W = 0.02 // thinnest line, as a fraction of the photo's width
const MAX_W = 0.13 // thickest line
const START_T = 0.3 // where the thickness slider starts (0 = thinnest, 1 = thickest)
const widthAt = (t) => MIN_W + (MAX_W - MIN_W) * t

/**
 * Before anything is sent: she colors over her name with a black marker (Lee's design, Dec 7).
 * The marker draws at a tip that sticks out above her finger, with a preview of the line's
 * thickness, so she can line it up exactly on the words at any slant. While a line is
 * being adjusted, a tapered "Line thickness" slider down the side of the photo (Lee's drawing: thick at the top, thin at
 * the bottom, a box to slide) sets how thick the line she just drew, and the next ones, are. Zoom in for small print; "Move photo" pans a zoomed photo.
 */
function CoverSheet({ original, onScan, onRetake, onClose }) {
  // [{ w, pts: [{ x, y }] }] in photo fractions. While she draws, pts is her path; when she lifts
  // her finger it becomes a straight line from start to end, which she can move and turn.
  const [strokes, setStrokes] = useState([])
  const [sel, setSel] = useState(-1) // the line with handles (the one just drawn, or one she tapped)
  const [ask, setAsk] = useState(false) // "Stop scanning?" after the X or a tap outside
  const [t, setT] = useState(START_T) // line thickness slider, 0 to 1
  const sliderRef = useRef(null)
  const [zoom, setZoom] = useState(1)
  const [mode, setMode] = useState('mark') // 'mark' | 'move'
  const [base, setBase] = useState(null) // photo size on screen at 100%
  const [touch, setTouch] = useState(null) // { fx, fy, tx, ty } screen points inside the view, while touching
  const [aiming, setAiming] = useState(false) // true for the first AIM_MS after she touches: the tip moves but doesn't draw yet
  const aimTimer = useRef(null)
  const bubbleRef = useRef(null)
  const wrapRef = useRef(null)
  const frameRef = useRef(null)
  const [bubbleH, setBubbleH] = useState(100)
  useEffect(() => () => clearTimeout(aimTimer.current), [])
  useLayoutEffect(() => {
    const h = bubbleRef.current?.offsetHeight
    if (h && Math.abs(h - bubbleH) > 1) setBubbleH(h)
  })
  // iPhone: holding a finger on a photo pops it out (Share / Save to Photos) or shows a magnifier.
  // Stopping the touch's default action keeps the photo in place; the drawing uses pointer events.
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const stop = (e) => e.preventDefault()
    el.addEventListener('touchstart', stop, { passive: false })
    el.addEventListener('contextmenu', stop)
    return () => {
      el.removeEventListener('touchstart', stop)
      el.removeEventListener('contextmenu', stop)
    }
  }, [])
  const drawing = useRef(null)
  const areaRef = useRef(null)
  const viewRef = useRef(null)
  const keep = useRef(null)

  const aspect = base ? base.h / base.w : 1
  const VB_W = 1000
  const VB_H = 1000 * aspect

  const middle = () => {
    const v = viewRef.current
    if (!v || !base) return { x: 0.5, y: 0.5 }
    return { x: (v.scrollLeft + v.clientWidth / 2) / (base.w * zoom), y: (v.scrollTop + v.clientHeight / 2) / (base.h * zoom) }
  }
  const zoomTo = (z) => {
    const k = Math.round(Math.min(ZOOM_MAX, Math.max(1, z)) * 10) / 10
    if (k === zoom || !base) return
    keep.current = middle()
    setZoom(k)
    if (k === 1) setMode('mark')
  }
  useLayoutEffect(() => {
    const v = viewRef.current
    const m = keep.current
    if (!v || !m || !base) return
    v.scrollLeft = m.x * base.w * zoom - v.clientWidth / 2
    v.scrollTop = m.y * base.h * zoom - v.clientHeight / 2
    keep.current = null
  }, [zoom, base])

  // Where the finger is, and where the marker's tip is (TIP_UP pixels above it), as photo fractions.
  const finger = (e) => {
    const r = areaRef.current.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }

  // Handles on the selected line: the middle box moves it, the end boxes turn it (and change its length).
  const grab = (e, part) => {
    e.preventDefault()
    e.stopPropagation()
    areaRef.current.setPointerCapture?.(e.pointerId)
    const st = strokes[sel]
    drawing.current = { edit: part, from: finger(e), a: st.pts[0], b: st.pts[st.pts.length - 1] }
  }

  const read = (e) => {
    const r = areaRef.current.getBoundingClientRect()
    const v = viewRef.current.getBoundingClientRect()
    return {
      tip: { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - TIP_UP - r.top) / r.height) },
      // The pointer stays inside the photo: near the top edge, the tip stops at the edge.
      screen: { fx: e.clientX - v.left, fy: e.clientY - v.top, tx: e.clientX - v.left, ty: Math.max(e.clientY - TIP_UP, v.top, r.top) - v.top },
    }
  }

  const down = (e) => {
    e.preventDefault()
    areaRef.current.setPointerCapture?.(e.pointerId)
    if (mode === 'move' && zoom > 1) {
      const v = viewRef.current
      drawing.current = { pan: true, sx: e.clientX, sy: e.clientY, sl: v.scrollLeft, st: v.scrollTop }
      return
    }
    // A tap right on an existing line picks it (so she can move or turn it) instead of drawing.
    const f = finger(e)
    const near = strokes.findIndex((st) => {
      if (st.pts.length !== 2) return false
      const [a, b] = st.pts
      const vx = b.x - a.x
      const vy = (b.y - a.y) * aspect
      const t = Math.max(0, Math.min(1, ((f.x - a.x) * vx + (f.y - a.y) * aspect * vy) / (vx * vx + vy * vy || 1)))
      const dx = f.x - (a.x + t * vx)
      const dy = (f.y - a.y) * aspect - t * vy
      return Math.hypot(dx, dy) < st.w / 2 + 0.015
    })
    if (near >= 0) {
      setSel(near)
      return
    }
    // First she aims: the pointer shows where the tip is, and nothing is drawn for AIM_MS,
    // so she can slide the tip onto the words. Then it starts drawing from wherever the tip is.
    const { tip, screen } = read(e)
    const d = { pan: false, aim: true, tip }
    drawing.current = d
    setTouch(screen)
    setAiming(true)
    clearTimeout(aimTimer.current)
    aimTimer.current = setTimeout(() => {
      if (drawing.current !== d) return
      d.aim = false
      setAiming(false)
      setStrokes((list) => {
        setSel(list.length)
        return [...list, { w: widthAt(t) / zoom, pts: [d.tip] }]
      })
    }, AIM_MS)
  }
  const moveTo = (e) => {
    const d = drawing.current
    if (!d) return
    if (d.pan) {
      viewRef.current.scrollLeft = d.sl - (e.clientX - d.sx)
      viewRef.current.scrollTop = d.st - (e.clientY - d.sy)
      return
    }
    if (d.edit) {
      const f = finger(e)
      const dx = f.x - d.from.x
      const dy = f.y - d.from.y
      const at = (p) => ({ x: clamp(p.x + dx), y: clamp(p.y + dy) })
      const pts = d.edit === 'mid' ? [at(d.a), at(d.b)] : d.edit === 'a' ? [at(d.a), d.b] : [d.a, at(d.b)]
      setStrokes((list) => list.map((st, i) => (i === sel ? { ...st, pts } : st)))
      return
    }
    const { tip, screen } = read(e)
    setTouch(screen)
    if (d.aim) {
      d.tip = tip
      return
    }
    setStrokes((list) => {
      const last = list[list.length - 1]
      return [...list.slice(0, -1), { ...last, pts: [...last.pts, tip] }]
    })
  }
  const up = () => {
    const d = drawing.current
    drawing.current = null
    clearTimeout(aimTimer.current)
    setTouch(null)
    setAiming(false)
    if (d && !d.pan && !d.edit && !d.aim) {
      // Straighten what she drew into one line from where she started to where she stopped.
      setStrokes((list) => {
        const last = list[list.length - 1]
        if (!last) return list
        const a = last.pts[0]
        const z = last.pts[last.pts.length - 1]
        const b = Math.hypot(z.x - a.x, z.y - a.y) < 0.01 ? { x: clamp(a.x + 0.06), y: a.y } : z
        return [...list.slice(0, -1), { ...last, pts: [a, b] }]
      })
    }
  }

  // Line thickness slider: changes the line she just drew (or tapped), and the next ones.
  const setThickness = (v) => {
    const k = Math.min(1, Math.max(0, v))
    setT(k)
    setStrokes((list) => list.map((st, i) => (i === sel ? { ...st, w: widthAt(k) / zoom } : st)))
  }
  const slideTo = (e) => {
    const r = sliderRef.current?.getBoundingClientRect()
    if (r) setThickness(1 - (e.clientY - r.top) / r.height) // top = thickest
  }
  const [sliding, setSliding] = useState(false)
  const slideDown = (e) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setSliding(true)
    slideTo(e)
  }
  const slideKey = (e) => {
    const step = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key]
    if (step) { e.preventDefault(); setThickness(t + step) }
  }

  // The photo as big as fits: the full width of the sheet, and up to 58% of the screen's height
  // (Lee, Dec 7: "the preview window should be bigger").
  const onImg = (e) => {
    if (base) return
    const img = e.currentTarget
    const nw = img.naturalWidth || img.clientWidth
    const nh = img.naturalHeight || img.clientHeight
    const maxW = wrapRef.current?.clientWidth || img.clientWidth
    const maxH = Math.round(window.innerHeight * 0.58)
    const k = Math.min(maxW / nw, maxH / nh)
    setBase({ w: Math.round(nw * k), h: Math.round(nh * k) })
  }

  const n = strokes.length
  const cur = sel >= 0 && sel < n && !touch ? strokes[sel] : null
  const handle = (p, part, label) => (
    <span key={part} data-testid={`line-${part}`} aria-label={label} role="button"
      onPointerDown={(e) => grab(e, part)}
      style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
      className="absolute z-10 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center">
      <span className="h-4 w-6 rounded-[4px] border-[3px] border-[#E07B00] bg-white/60 shadow" />
    </span>
  )
  const linePx = base ? widthAt(t) * base.w : 20 // how thick the line looks on screen now

  // Where the helper bubble goes: centered just above the marker's tip.
  // It may reach above the photo (over the instructions) so it is never under her finger.
  const bubbleSpot = () => {
    const view = frameRef.current
    const ww = wrapRef.current?.clientWidth ?? 300
    const ox = view?.offsetLeft ?? 0
    const oy = view?.offsetTop ?? 0
    const w = Math.min(260, ww - 8)
    const tipTop = oy + touch.ty - linePx / 2 - 6
    const left = Math.min(Math.max(ox + touch.tx - w / 2, 4), ww - w - 4)
    return { width: w, top: tipTop - bubbleH - 8, left }
  }

  return (
    <Sheet title="Hide private info" onClose={() => setAsk(true)} labelId="cover-sheet-h">
      {/* The X (or a tap outside) asks first, so closing never throws the photo away by accident. */}
      {ask && (
        <div className="mb-3 rounded-2xl border-2 border-brand-ink bg-card p-3" role="alertdialog" aria-label="Stop scanning?" data-testid="stop-ask">
          <p className="m-0 text-lg font-bold">Stop scanning? This photo won&rsquo;t be used.</p>
          <div className="mt-3 space-y-3">
            <button type="button" className={btnPrimary} onClick={() => setAsk(false)}>Keep going</button>
            <button type="button" className={btnSecondary} onClick={onClose}>Stop</button>
          </div>
        </div>
      )}
      {/* One short line, and it changes as she goes, so the photo fits on the screen even with big text. */}
      {/* Both hints take the same space (one is invisible), so the photo doesn't jump when the hint changes. */}
      <div className="grid text-base leading-snug">
        <p className={`col-start-1 row-start-1 m-0 ${n === 0 ? '' : 'invisible'}`} aria-hidden={n !== 0} data-testid={n === 0 ? 'cover-hint' : undefined}>
          <b>Touch the photo</b> to hide your <b>name</b> and <b>barcode</b>, so AI can&rsquo;t read them.
        </p>
        <p className={`col-start-1 row-start-1 m-0 ${n === 0 ? 'invisible' : ''}`} aria-hidden={n === 0} data-testid={n === 0 ? undefined : 'cover-hint'}>
          Drag the <b>boxes</b> to move a line. Slide the <b>bar</b> to change its size.
        </p>
      </div>

      {/* Lee, Dec 7: the main controls go ABOVE the photo, so nothing important is hidden below it. */}
      <button type="button" className={`${btnPrimary} mt-3`} onClick={() => onScan([], strokes)}>
        {n === 0 ? 'Scan it, nothing covered' : 'Looks good, scan it'}
      </button>

      {/* Zoom slider (Lee's drawing): a magnifier with − at the left, one with + at the right, a ring to slide. */}
      <div className="mt-3 flex items-center gap-1" data-testid="zoom-slider">
        <button type="button" aria-label="Zoom out" onClick={() => zoomTo(zoom - 0.5)} disabled={zoom <= 1}
          className="flex size-12 shrink-0 items-center justify-center text-ink disabled:opacity-30"><Magnifier plus={false} /></button>
        <input type="range" min="1" max={ZOOM_MAX} step="0.1" value={zoom} disabled={!base}
          onChange={(e) => zoomTo(Number(e.target.value))} aria-label="Zoom" aria-valuetext={`${Math.round(zoom * 100)} percent`}
          className="zoom-range min-w-0 flex-1" />
        <button type="button" aria-label="Zoom in" onClick={() => zoomTo(zoom + 0.5)} disabled={zoom >= ZOOM_MAX || !base}
          className="flex size-12 shrink-0 items-center justify-center text-ink disabled:opacity-30"><Magnifier plus /></button>
      </div>
      {zoom > 1 && (
        <div className="mt-3 grid grid-cols-2 gap-3" role="group" aria-label="What your finger does">
          <button type="button" aria-pressed={mode === 'mark'} onClick={() => setMode('mark')}
            className={`${mode === 'mark' ? btnPrimary : btnSecondary} whitespace-nowrap !px-2`}>Marker</button>
          <button type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}
            className={`${mode === 'move' ? btnPrimary : btnSecondary} whitespace-nowrap !px-2`}>Move photo</button>
        </div>
      )}

      <div ref={wrapRef} className="relative my-3 flex justify-center">
        {/* The frame doesn't scroll; the photo inside it does when zoomed. The marker and the size slider sit
            on the frame, so they stay put under her finger at any zoom (Lee, Dec 7: at 150% the marker
            was drawn too high, hidden behind the pop-up). */}
        <div ref={frameRef} data-no-swipe className="relative" style={base ? { width: base.w, height: base.h } : undefined}>
        <div ref={viewRef} data-testid="cover-view" className="relative touch-none select-none overflow-hidden rounded-2xl border-2 border-line"
          style={base ? { width: base.w, height: base.h, WebkitTouchCallout: 'none', WebkitUserSelect: 'none' } : { WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}>
          <div ref={areaRef}
            className={`relative touch-none select-none ${mode === 'move' && zoom > 1 ? 'cursor-grab' : 'cursor-crosshair'}`}
            style={base ? { width: base.w * zoom, height: base.h * zoom } : undefined}
            onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}
            data-testid="cover-area" role="img"
            aria-label={`Your photo of the label, with ${n} marker ${n === 1 ? 'line' : 'lines'}. Zoom ${Math.round(zoom * 100)} percent.`}>
            <img src={original} alt="" draggable={false} onLoad={onImg} style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
              className={`pointer-events-none select-none ${base ? 'block h-full w-full' : 'block max-h-[44dvh] w-auto max-w-full'}`} />
            {base && (
              <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                {strokes.map((st, i) => (
                  <polyline key={i} data-testid="marker-line" fill="none" stroke="#000" strokeLinecap="round" strokeLinejoin="round"
                    strokeWidth={st.w * VB_W}
                    points={(st.pts.length === 1 ? [st.pts[0], st.pts[0]] : st.pts).map((p) => `${p.x * VB_W},${p.y * VB_H}`).join(' ')} />
                ))}
              </svg>
            )}
            {cur && cur.pts.length === 2 && [
              handle(cur.pts[0], 'a', 'Turn the line from this end'),
              handle({ x: (cur.pts[0].x + cur.pts[1].x) / 2, y: (cur.pts[0].y + cur.pts[1].y) / 2 }, 'mid', 'Move the line'),
              handle(cur.pts[1], 'b', 'Turn the line from this end'),
            ]}
          </div>
        </div>

          {/* The marker: a small marker icon from her finger up to the tip, and a box showing the line's thickness at the tip. */}
          {touch && mode === 'mark' && (
            <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden rounded-2xl" data-testid="marker-tip">
              {/* A little marker (Lee's icon) standing on her finger, its tip pointing up at the spot it draws. */}
              <g data-testid="marker-icon" strokeLinejoin="round"
                transform={`translate(${touch.tx} ${touch.ty + linePx / 2 + 4}) scale(${Math.min(1.2, Math.max(0.5, (touch.fy - 6 - (touch.ty + linePx / 2 + 4)) / 72))})`}>
                <path d="M0 0 L-4.5 11 L4.5 11 Z" fill="#111" stroke="#111" strokeWidth="2" />
                <rect x="-7" y="11" width="14" height="10" rx="2" fill="#E8453C" stroke="#111" strokeWidth="2.5" />
                <rect x="-11" y="21" width="22" height="36" rx="3" fill="#E6D8C6" stroke="#111" strokeWidth="2.5" />
                <rect x="-4" y="28" width="8" height="22" rx="1.5" fill="#E8453C" stroke="#111" strokeWidth="2" />
                <rect x="-11" y="57" width="22" height="15" rx="3" fill="#E8453C" stroke="#111" strokeWidth="2.5" />
                <path d="M-4 60 V69 M4 60 V69" stroke="#B5302A" strokeWidth="2" />
              </g>
              <rect x={touch.tx - Math.max(linePx, 14) / 2 - 3} y={touch.ty - linePx / 2 - 3} width={Math.max(linePx, 14) + 6} height={linePx + 6}
                rx="4" fill="none" stroke="#E07B00" strokeWidth="3" />
            </svg>
          )}

          {/* Line thickness: a tapered slider down the left side of the photo (thick at the top, thin at the
              bottom). Only shows while a line is being adjusted (its boxes are showing), as Lee asked.
              She slides the box up for a thicker line, down for a thinner one. */}
          {base && ((cur && !touch) || sliding) && (
            <div className="absolute inset-y-3 left-1 flex w-14 flex-col items-center" data-testid="thickness-slider">
              <div ref={sliderRef} role="slider" tabIndex={0} aria-label="Line thickness" aria-orientation="vertical"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t * 100)}
                aria-valuetext={t > 0.66 ? 'Thick' : t > 0.33 ? 'Medium' : 'Thin'}
                onPointerDown={slideDown} onPointerMove={(e) => sliding && slideTo(e)}
                onPointerUp={() => setSliding(false)} onPointerCancel={() => setSliding(false)} onKeyDown={slideKey}
                className="relative w-full flex-1 touch-none select-none">
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 56 100" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M 14 2 Q 14 0 17 0 L 39 0 Q 42 0 42 2 L 28.6 100 L 27.4 100 Z" fill="#fff" opacity="0.75" />
                  <path d="M 17 3 Q 17 1.5 19 1.5 L 37 1.5 Q 39 1.5 39 3 L 28.3 98.5 L 27.7 98.5 Z" fill="#6b6b6b" />
                </svg>
                <span data-testid="thickness-thumb"
                  className="pointer-events-none absolute left-1/2 h-6 w-12 -translate-x-1/2 -translate-y-1/2 rounded-md border-4 border-black bg-white shadow"
                  style={{ top: `${(1 - t) * 100}%` }} />
                {sliding && (
                  <span className="pointer-events-none absolute left-full ml-2 -translate-y-1/2 rounded-full bg-black"
                    style={{ top: `${(1 - t) * 100}%`, width: Math.max(linePx, 6) * 2, height: Math.max(linePx, 6) }} />
                )}
              </div>
              <span className="mt-1 rounded-md bg-white/85 px-1 text-sm font-extrabold leading-tight text-ink">Size</span>
            </div>
          )}
        </div>

        {/* The helper bubble: sits just above the marker's tip, where her finger can't block it.
            First "aim", with a bar that fills over AIM_MS, then "Go". */}
        {touch && mode === 'mark' && (
          <div ref={bubbleRef} className="pointer-events-none absolute z-20 rounded-2xl border-2 border-brand-ink bg-card px-3 py-2 text-ink shadow-lg"
            style={bubbleSpot()} data-testid="aim-bubble" role="status">
            {aiming ? (
              <>
                <p className="m-0 text-base leading-snug">Put the <b>tip of the marker</b> over the text you want to hide.</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
                  <div className="aim-fill h-full rounded-full bg-brand" style={{ animationDuration: `${AIM_MS}ms` }} />
                </div>
              </>
            ) : (
              <p className="m-0 text-base leading-snug"><b>Go!</b> Slide over it, then lift your finger.</p>
            )}
          </div>
        )}
      </div>

      {/* Undo arrow at the photo's corner (Lee's design: the arrow only, no circle around it). */}
      <div className="relative mb-2 flex min-h-12 items-center justify-end">
        <button type="button" data-testid="undo-icon" aria-label="Undo" title="Undo"
          onClick={() => { setStrokes((l) => l.slice(0, -1)); setSel(n - 2) }} disabled={n === 0}
          className="flex size-12 items-center justify-center text-ink disabled:opacity-30">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6.5 4.5v6h6" />
            <path d="M6.5 10.5C9 7.5 12 6.5 14.5 7.5c3 1.2 4.2 4.6 2.8 7.6c-1.2 2.6-4 3.9-6.8 3.4" />
          </svg>
        </button>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={`${btnSecondary} whitespace-nowrap !px-2`} onClick={() => { setStrokes((l) => l.slice(0, -1)); setSel(n - 2) }} disabled={n === 0}>Undo</button>
          <button type="button" className={`${btnSecondary} whitespace-nowrap !px-2`} onClick={() => { setStrokes([]); setSel(-1) }} disabled={n === 0}>Start over</button>
        </div>
        <button type="button" onClick={onRetake} className="min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
          Take another photo
        </button>
      </div>
    </Sheet>
  )
}

/** Magnifying glass with − or + (for the zoom slider). */
function Magnifier({ plus }) {
  return (
    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M15.2 15.2 21 21" strokeWidth="2.8" />
      <path d="M6.8 10h6.4" />
      {plus && <path d="M10 6.8v6.4" />}
    </svg>
  )
}
