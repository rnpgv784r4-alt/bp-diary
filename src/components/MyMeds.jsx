import { useRef, useState } from 'react'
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

/**
 * Before anything is sent: she drags a finger over private parts (name, address)
 * and each drag becomes a solid black box. A tap drops a ready-made box there.
 */
function CoverSheet({ original, onScan, onRetake, onClose }) {
  const [boxes, setBoxes] = useState([SUGGESTED_BOX])
  const [draft, setDraft] = useState(null) // box being drawn
  const start = useRef(null)
  const imgRef = useRef(null)

  const at = (e) => {
    const r = imgRef.current.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }
  }
  const boxFrom = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })

  const down = (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    start.current = at(e)
    setDraft(boxFrom(start.current, start.current))
  }
  const move = (e) => {
    if (!start.current) return
    setDraft(boxFrom(start.current, at(e)))
  }
  const up = (e) => {
    if (!start.current) return
    const a = start.current
    start.current = null
    setDraft(null)
    let b = boxFrom(a, at(e))
    if (b.w < 0.04 || b.h < 0.03) {
      // A tap: drop a box about one line of label text tall, centred on the finger.
      const w = 0.5
      const h = 0.1
      b = { x: clamp(a.x - w / 2), y: clamp(a.y - h / 2), w, h }
      b.w = Math.min(w, 1 - b.x)
      b.h = Math.min(h, 1 - b.y)
    }
    setBoxes((list) => [...list, b])
  }

  const pct = (b) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` })
  const n = boxes.length

  return (
    <Sheet title="Cover anything private" onClose={onClose} labelId="cover-sheet-h">
      <p className="m-0 text-xl">Drag your finger over anything you don’t want sent, like your name or address. A black box covers it.</p>
      <p className="m-0 mt-2 text-lg text-ink-soft">We started with a box over the top of the label, where your name usually is.</p>

      <div className="my-4 flex justify-center">
        <div
          className="relative inline-block touch-none select-none overflow-hidden rounded-2xl border-2 border-line"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setDraft(null) }}
          data-testid="cover-area" role="img"
          aria-label={`Your photo of the label, with ${n} black ${n === 1 ? 'box' : 'boxes'}. Drag on it to cover more.`}
        >
          <img ref={imgRef} src={original} alt="" draggable={false} className="block max-h-[50dvh] w-auto max-w-full" />
          {boxes.map((b, i) => (
            <div key={i} data-testid="cover-box" className="pointer-events-none absolute bg-black" style={pct(b)} />
          ))}
          {draft && <div className="pointer-events-none absolute border-4 border-dashed border-due bg-black/60" style={pct(draft)} />}
        </div>
      </div>

      <p className="m-0 mb-3 text-center text-lg font-bold" role="status">
        {n === 0 ? 'Nothing is covered.' : n === 1 ? '1 black box' : `${n} black boxes`}
      </p>

      <div className="space-y-3">
        <button type="button" className={btnPrimary} onClick={() => onScan(boxes)}>
          {n === 0 ? 'Scan it, nothing covered' : 'Looks good, scan it'}
        </button>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={btnSecondary} disabled={n === 0} onClick={() => setBoxes((l) => l.slice(0, -1))}>
            Undo last box
          </button>
          <button type="button" className={btnSecondary} disabled={n === 0} onClick={() => setBoxes([])}>
            Clear all boxes
          </button>
        </div>
        <button type="button" onClick={onRetake} className="min-h-12 w-full text-lg font-bold text-brand underline underline-offset-4">
          Take another photo
        </button>
      </div>
    </Sheet>
  )
}
