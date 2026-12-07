import { useLayoutEffect, useRef, useState } from 'react'
import { doctorsOf, telHref } from '../lib/doctors.js'
import { MED_FIELDS, blankMed, cleanMed, medsOf } from '../lib/meds.js'
import { SUGGESTED_BOX, coverPhoto, photoToJpeg, readLabel } from '../lib/scan.js'
import { CameraIcon, PencilIcon, PhoneIcon, PlusIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import { btnPrimary, btnSecondary, field } from './ui.js'

const NOT_SHARING = 'Scanning a label needs family sharing turned on (Me tab). You can type the medicine in instead.'

/** Doctor tab: her medicines. Scan a pill bottle, check what was read, then confirm before saving. */
export default function MyMeds({ settings, setSettings, toast, readOnly, who, scanCreds }) {
  const list = medsOf(settings)
  const [editing, setEditing] = useState(null) // { med, scanned, unreadable, photo }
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

  // Burns the black boxes into the picture, then sends only that covered picture.
  const sendScan = async (original, boxes) => {
    let photo = null
    try {
      const covered = await coverPhoto(original, boxes)
      photo = covered.dataUrl
      setScan({ stage: 'reading', photo, covered: boxes.length > 0 })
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
        covered: boxes.length > 0,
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
    <section aria-labelledby="meds-h" className="mb-6 rounded-3xl bg-card p-5 elev">
      <h2 id="meds-h" className="m-0 text-xl font-extrabold">{readOnly ? `${who || 'Their'}${who ? '’s' : ''} medications` : 'My medications'}</h2>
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

      <ul className="m-0 mt-3 list-none space-y-3 p-0">
        {list.map((m) => {
          const tel = telHref(m.pharmacyPhone)
          return (
            <li key={m.id} className="rounded-2xl border-2 border-line bg-paper p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-xl font-extrabold [overflow-wrap:anywhere]">
                    {m.name || 'Name not added'}{m.strength && <> <span className="whitespace-nowrap font-bold text-ink-soft">{m.strength}</span></>}
                  </p>
                  {m.directions && <p className="m-0 mt-1 text-lg">{m.directions}</p>}
                  {m.prescriber && <p className="m-0 mt-1 text-base text-ink-soft">Prescribed by {m.prescriber}</p>}
                  {(m.pharmacy || m.rx) && (
                    <p className="m-0 text-base text-ink-soft">{[m.pharmacy, m.rx && `Rx ${m.rx}`].filter(Boolean).join(' · ')}</p>
                  )}
                  {m.refills && <p className="m-0 text-base text-ink-soft">Refills: {m.refills}</p>}
                </div>
                {!readOnly && (
                  <button type="button" onClick={() => setEditing({ med: m, scanned: false, unreadable: [], photo: null })}
                    aria-label={`Edit ${m.name || 'medicine'}`}
                    className="-mr-2 -mt-2 flex size-12 shrink-0 items-center justify-center text-brand">
                    <PencilIcon size={24} />
                  </button>
                )}
              </div>
              {m.pharmacyPhone && (
                tel
                  ? (
                    <a href={tel} aria-label={`Call ${m.pharmacy || 'the pharmacy'} at ${m.pharmacyPhone}`}
                      className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-brand px-3 text-[min(1.15rem,5.2vw)] font-extrabold text-brand transition active:scale-[.98]">
                      <PhoneIcon size={22} />
                      <span className="min-w-0 text-center [overflow-wrap:anywhere]">Call pharmacy <span className="tabular-nums">{m.pharmacyPhone}</span></span>
                    </a>
                  )
                  : <p className="m-0 mt-1 text-lg">{m.pharmacyPhone}</p>
              )}
            </li>
          )
        })}
      </ul>

      {!readOnly && (
        <div className="mt-3 space-y-3">
          <button type="button" onClick={startScan} className={btnPrimary}>
            <CameraIcon size={24} /> Scan a pill bottle
          </button>
          <button type="button" onClick={typeItIn} className={btnSecondary}>
            <PlusIcon size={22} /> Type in a medicine
          </button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPhoto}
            aria-hidden="true" tabIndex={-1} data-testid="med-photo" />
        </div>
      )}

      {scan?.stage === 'cover' && (
        <CoverSheet original={scan.original} onScan={(boxes) => sendScan(scan.original, boxes)}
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
    </section>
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
                      className={`min-h-12 rounded-2xl border-2 px-3 text-lg font-bold ${m.prescriber === n ? 'border-brand bg-brand text-on-brand' : 'border-line bg-paper text-ink'}`}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        <button type="submit" className={btnPrimary} disabled={!ok}>Next: check it</button>
        {!isNew && (
          <button type="button" onClick={() => onRemove(m)} className="min-h-12 w-full text-lg font-bold text-brand underline underline-offset-4">
            Remove this medicine
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** Clamp a fraction to the photo. */
const clamp = (v) => Math.min(1, Math.max(0, v))
const MIN = 0.06 // smallest box, as a fraction of the photo
const CORNERS = ['nw', 'ne', 'sw', 'se']

/**
 * Before anything is sent: one black box she moves over her name (drag the middle)
 * and sizes with the four corners. "+ Add another box" covers a second spot.
 * Lee's design, Dec 7: one box with corner handles, plus an option to add more.
 */
const ZOOMS = [1, 1.5, 2, 3, 4]

function CoverSheet({ original, onScan, onRetake, onClose }) {
  const [boxes, setBoxes] = useState([SUGGESTED_BOX])
  const [sel, setSel] = useState(0) // which box has the corner handles
  const [zoom, setZoom] = useState(1)
  const [base, setBase] = useState(null) // the photo's on-screen size at 100%
  const drag = useRef(null) // { i, mode: 'move' | 'pan' | corner, ... }
  const areaRef = useRef(null) // the photo layer (grows with zoom)
  const viewRef = useRef(null) // the window onto it (stays the same size)
  const keep = useRef(null) // photo point to keep in the middle when zooming

  const at = (e) => {
    const r = areaRef.current.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }
  }

  // The middle of what's showing, as a fraction of the photo.
  const middle = () => {
    const v = viewRef.current
    if (!v || !base) return { x: 0.5, y: 0.5 }
    return { x: (v.scrollLeft + v.clientWidth / 2) / (base.w * zoom), y: (v.scrollTop + v.clientHeight / 2) / (base.h * zoom) }
  }

  const changeZoom = (dir) => {
    const k = ZOOMS.indexOf(zoom) + dir
    if (k < 0 || k >= ZOOMS.length) return
    // Zoom in on the box she's working on (or the middle, if there's none).
    const b = boxes[sel]
    keep.current = b && dir > 0 ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : middle()
    setZoom(ZOOMS[k])
  }

  // After zooming, scroll so the same part of the label stays in the middle.
  useLayoutEffect(() => {
    const v = viewRef.current
    const m = keep.current
    if (!v || !m || !base) return
    v.scrollLeft = m.x * base.w * zoom - v.clientWidth / 2
    v.scrollTop = m.y * base.h * zoom - v.clientHeight / 2
    keep.current = null
  }, [zoom, base])

  const begin = (e, i, mode) => {
    e.preventDefault()
    e.stopPropagation()
    areaRef.current.setPointerCapture?.(e.pointerId)
    setSel(i)
    drag.current = { i, mode, from: at(e), box: boxes[i] }
  }

  // Dragging the photo itself (not a box) moves around a zoomed-in photo.
  const beginPan = (e) => {
    if (zoom === 1) return
    e.preventDefault()
    areaRef.current.setPointerCapture?.(e.pointerId)
    const v = viewRef.current
    drag.current = { mode: 'pan', sx: e.clientX, sy: e.clientY, sl: v.scrollLeft, st: v.scrollTop }
  }

  const move = (e) => {
    const d = drag.current
    if (!d) return
    if (d.mode === 'pan') {
      viewRef.current.scrollLeft = d.sl - (e.clientX - d.sx)
      viewRef.current.scrollTop = d.st - (e.clientY - d.sy)
      return
    }
    const p = at(e)
    const dx = p.x - d.from.x
    const dy = p.y - d.from.y
    const b = d.box
    let next
    if (d.mode === 'move') {
      next = { ...b, x: clamp(Math.min(b.x + dx, 1 - b.w)), y: clamp(Math.min(b.y + dy, 1 - b.h)) }
    } else {
      let x0 = b.x
      let y0 = b.y
      let x1 = b.x + b.w
      let y1 = b.y + b.h
      const min = MIN / zoom // zoomed in, boxes can be made smaller
      if (d.mode.includes('w')) x0 = clamp(Math.min(x0 + dx, x1 - min))
      if (d.mode.includes('e')) x1 = clamp(Math.max(x1 + dx, x0 + min))
      if (d.mode.includes('n')) y0 = clamp(Math.min(y0 + dy, y1 - min))
      if (d.mode.includes('s')) y1 = clamp(Math.max(y1 + dy, y0 + min))
      next = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
    }
    setBoxes((list) => list.map((x, k) => (k === d.i ? next : x)))
  }
  const end = () => { drag.current = null }

  // A new box appears in the middle of what's showing, sized for the current zoom.
  const add = () => {
    const m = middle()
    const w = Math.min(0.5, 0.6 / zoom)
    const h = Math.min(0.12, 0.15 / zoom)
    setBoxes((list) => {
      setSel(list.length)
      return [...list, { x: clamp(Math.min(m.x - w / 2, 1 - w)), y: clamp(Math.min(m.y - h / 2, 1 - h)), w, h }]
    })
  }
  const remove = () => {
    setBoxes((list) => list.filter((_, k) => k !== sel))
    setSel(0)
  }

  const onImg = (e) => {
    if (!base) setBase({ w: e.currentTarget.clientWidth, h: e.currentTarget.clientHeight })
  }

  const pct = (b) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` })
  const corner = { nw: '-left-[22px] -top-[22px] cursor-nwse-resize', ne: '-right-[22px] -top-[22px] cursor-nesw-resize', sw: '-left-[22px] -bottom-[22px] cursor-nesw-resize', se: '-right-[22px] -bottom-[22px] cursor-nwse-resize' }
  const n = boxes.length
  const zi = ZOOMS.indexOf(zoom)

  return (
    <Sheet title="Cover anything private" onClose={onClose} labelId="cover-sheet-h">
      <p className="m-0 text-xl">
        <b>Move the black box</b> over your name: drag it with your finger. <b>Drag a corner</b> to make it bigger or smaller.
      </p>
      <p className="m-0 mt-2 text-lg text-ink-soft">Small print? Tap <b>Zoom in</b>, then drag the photo to look around.</p>

      <div className="my-4 flex justify-center">
        <div ref={viewRef} data-testid="cover-view"
          className="relative overflow-hidden rounded-2xl border-2 border-line"
          style={base ? { width: base.w, height: base.h } : undefined}>
          <div ref={areaRef}
            className={`relative touch-none select-none ${zoom > 1 ? 'cursor-grab' : ''}`}
            style={base ? { width: base.w * zoom, height: base.h * zoom } : undefined}
            onPointerDown={beginPan} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
            data-testid="cover-area" role="img"
            aria-label={`Your photo of the label, with ${n} black ${n === 1 ? 'box' : 'boxes'}. Zoom ${Math.round(zoom * 100)} percent.`}
          >
            <img src={original} alt="" draggable={false} onLoad={onImg}
              className={base ? 'block h-full w-full' : 'block max-h-[50dvh] w-auto max-w-full'} />
            {boxes.map((b, i) => (
              <div key={i} data-testid="cover-box" style={pct(b)}
                onPointerDown={(e) => begin(e, i, 'move')}
                className={`absolute cursor-move bg-black ${i === sel ? 'outline outline-[3px] outline-offset-2 outline-[#E07B00]' : ''}`}>
                {i === sel && CORNERS.map((c) => (
                  // A big invisible touch area with a small visible handle in the middle; same size at any zoom.
                  <span key={c} data-testid={`corner-${c}`} onPointerDown={(e) => begin(e, i, c)}
                    className={`absolute flex size-11 items-center justify-center ${corner[c]}`}>
                    <span className="size-5 rounded-[5px] border-[3px] border-[#E07B00] bg-white" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="m-0 mb-2 text-center text-base font-bold text-ink-soft tabular-nums" role="status">Zoom {Math.round(zoom * 100)}%</p>
      <div className="mb-3 grid grid-cols-2 gap-3">
        <button type="button" className={`${btnSecondary} whitespace-nowrap !px-2`} onClick={() => changeZoom(-1)} disabled={zi <= 0}>− Zoom out</button>
        <button type="button" className={`${btnSecondary} whitespace-nowrap !px-2`} onClick={() => changeZoom(1)} disabled={zi >= ZOOMS.length - 1 || !base}>+ Zoom in</button>
      </div>

      <div className="space-y-3">
        <button type="button" className={btnPrimary} onClick={() => onScan(boxes)}>
          {n === 0 ? 'Scan it, nothing covered' : 'Looks good, scan it'}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={`${btnSecondary} whitespace-nowrap !px-2`} onClick={add} disabled={n >= 6}>+ Add box</button>
          <button type="button" className={`${btnSecondary} whitespace-nowrap !px-2`} onClick={remove} disabled={n === 0}>Remove box</button>
        </div>
        <button type="button" onClick={onRetake} className="min-h-12 w-full text-lg font-bold text-brand underline underline-offset-4">
          Take another photo
        </button>
      </div>
    </Sheet>
  )
}
