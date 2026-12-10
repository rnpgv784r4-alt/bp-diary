import Fold from './Fold.jsx'
import { useState } from 'react'
import { DOCTOR_TYPES, blankDoctor, doctorsOf, telHref, typeLabel, withDoctors } from '../lib/doctors.js'
import { PencilIcon, PhoneIcon, PlusIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import { btnPrimary, btnSecondary } from './ui.js'

const field =
  'min-h-14 w-full rounded-2xl border-2 border-field-line bg-field px-4 text-xl font-semibold text-ink focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/20'

/** Doctor tab: the care team, each with a one-tap Call button. */
export default function MyDoctors({ settings, setSettings, toast, readOnly, who }) {
  const list = doctorsOf(settings)
  const [editing, setEditing] = useState(null) // a doctor object, or null

  const save = (doc) => {
    const next = list.some((d) => d.id === doc.id) ? list.map((d) => (d.id === doc.id ? doc : d)) : [...list, doc]
    setSettings((s) => withDoctors(s, next))
    setEditing(null)
    toast('Doctor saved')
  }
  const remove = (doc) => {
    if (!window.confirm(`Remove ${doc.name || typeLabel(doc)} from your doctors?`)) return
    setSettings((s) => withDoctors(s, list.filter((d) => d.id !== doc.id)))
    setEditing(null)
    toast('Doctor removed')
  }

  return (
    <Fold id="doctors" headingId="docs-h" title={readOnly ? `${who || 'Their'}${who ? '’s' : ''} doctors` : 'My doctors'}
      summary={list.length === 0 ? 'None added yet' : `${list.length === 1 ? '1 doctor' : `${list.length} doctors`}: ${list.map((d) => d.name || typeLabel(d)).join(', ')}`}>
      {list.length === 0 && (
        <p className="m-0 mt-1 text-lg text-ink-soft">
          {readOnly
            ? `${who || 'They'} hasn’t added any doctors yet.`
            : 'Add your doctors so you can call them with one tap, and so their names go on your report.'}
        </p>
      )}
      {!readOnly && list.length > 0 && (
        <p className="m-0 mt-1 text-base text-ink-soft">If you share with family, they see these doctors too.</p>
      )}

      <ul className="m-0 mt-3 list-none space-y-3 p-0">
        {list.map((d) => {
          const tel = telHref(d.phone)
          return (
            <li key={d.id} className="rounded-2xl border-2 border-line bg-paper p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-base font-bold uppercase tracking-wide text-ink-soft">{typeLabel(d)}</p>
                  <p className="m-0 text-xl font-extrabold">{d.name || 'Name not added'}</p>
                </div>
                {!readOnly && (
                  <button type="button" onClick={() => setEditing(d)} aria-label={`Edit ${d.name || typeLabel(d)}`}
                    className="-mr-2 -mt-2 flex size-12 shrink-0 items-center justify-center text-brand-ink">
                    <PencilIcon size={24} />
                  </button>
                )}
              </div>
              {d.phone && (
                tel
                  ? (
                    <a href={tel} aria-label={`Call ${d.name || typeLabel(d)} at ${d.phone}`}
                      className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand px-3 text-[min(1.25rem,5.6vw)] font-extrabold text-on-brand transition active:scale-[.98]">
                      <PhoneIcon size={22} /> <span className="min-w-0 text-center tabular-nums [overflow-wrap:anywhere]">{d.phone}</span>
                    </a>
                  )
                  : <p className="m-0 mt-1 text-lg">{d.phone}</p>
              )}
            </li>
          )
        })}
      </ul>

      {!readOnly && (
        <button type="button" onClick={() => setEditing(blankDoctor(list.some((d) => d.type === 'primary') ? 'cardiologist' : 'primary'))}
          className={`${btnSecondary} mt-3`}>
          <PlusIcon size={22} /> Add a doctor
        </button>
      )}

      {editing && (
        <DoctorSheet doctor={editing} isNew={!list.some((d) => d.id === editing.id)}
          onSave={save} onRemove={remove} onClose={() => setEditing(null)} />
      )}
    </Fold>
  )
}

function DoctorSheet({ doctor, isNew, onSave, onRemove, onClose }) {
  const [d, setD] = useState(doctor)
  const set = (k) => (e) => setD((x) => ({ ...x, [k]: e.target.value }))
  const ok = d.name.trim() || d.phone.trim()

  return (
    <Sheet title={isNew ? 'Add a doctor' : 'Edit doctor'} onClose={onClose} labelId="doc-sheet-h">
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault()
        if (ok) onSave({ ...d, name: d.name.trim(), phone: d.phone.trim(), other: d.other.trim() })
      }}>
        <fieldset>
          <legend className="mb-2 text-lg font-extrabold">Type of doctor</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2">
            {DOCTOR_TYPES.map((t) => (
              <button key={t.id} type="button" aria-pressed={d.type === t.id} onClick={() => setD((x) => ({ ...x, type: t.id }))}
                className={`min-h-12 rounded-2xl border-2 px-3 py-2 text-left text-lg font-bold ${
                  d.type === t.id ? 'border-brand-ink bg-brand text-on-brand' : 'border-line bg-paper text-ink'
                }`}>
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        {d.type === 'other' && (
          <div>
            <label htmlFor="doc-other" className="mb-1 block text-lg font-extrabold">What kind of doctor?</label>
            <input id="doc-other" className={field} placeholder="e.g. Eye doctor" value={d.other} onChange={set('other')} />
          </div>
        )}
        <div>
          <label htmlFor="doc-name" className="mb-1 block text-lg font-extrabold">Doctor&rsquo;s name</label>
          <input id="doc-name" className={field} autoComplete="off" placeholder="e.g. Dr. Patel" value={d.name} onChange={set('name')} />
        </div>
        <div>
          <label htmlFor="doc-phone" className="mb-1 block text-lg font-extrabold">Phone number</label>
          <input id="doc-phone" type="tel" inputMode="tel" autoComplete="off" className={field} placeholder="e.g. 312-555-0100"
            value={d.phone} onChange={set('phone')} />
        </div>
        <button type="submit" className={btnPrimary} disabled={!ok}>{isNew ? 'Add doctor' : 'Save changes'}</button>
        {!isNew && (
          <button type="button" onClick={() => onRemove(d)} className="min-h-12 w-full text-lg font-bold text-brand-ink underline underline-offset-4">
            Remove this doctor
          </button>
        )}
      </form>
    </Sheet>
  )
}
