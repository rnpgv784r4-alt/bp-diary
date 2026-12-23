import { CATEGORIES, categorize } from '../lib/bpCategories.js'
import StatusChip from './StatusChip.jsx'
import { fmtFullDate, fmtTime } from '../lib/dates.js'
import { tagLabel } from '../lib/summaryText.js'
import { TrashIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import { ReactionBar, ReactionChips } from './Reactions.jsx'

/** Everything about one reading. Delete lives here (with confirmation), away from the list. */
export default function ReadingDetails({ reading: r, onClose, onDelete, reactions, mine, onReact, who, toast, more = null }) {
  const d = new Date(r.ts)
  const cat = CATEGORIES[categorize(r.sys, r.dia)]
  const notes = (r.tags || []).map(tagLabel)
  return (
    <Sheet title={fmtFullDate(d)} onClose={onClose} labelId="detail-h">
      <p className="m-0 text-xl text-ink-soft">{r.session === 'morning' ? 'Morning' : 'Evening'} reading · {fmtTime(d)}{typeof r.id === 'string' && r.id.startsWith('hk-') ? ' · From the cuff' : ''}</p>
      <dl className="m-0 mt-3 space-y-4">
        <div>
          <dt className="text-lg text-ink-soft">Blood pressure</dt>
          <dd className="m-0 flex flex-wrap items-baseline gap-x-3">
            <span className="bp-hero font-extrabold">{r.sys}/{r.dia}</span>
            <span className="text-xl font-semibold text-ink-soft">mmHg</span>
          </dd>
          <dd className="m-0 mt-1 text-lg">Top number (systolic) <b>{r.sys}</b> · Bottom number (diastolic) <b>{r.dia}</b></dd>
        </div>
        <div>
          <dt className="text-lg text-ink-soft">Category</dt>
          <dd className="m-0 mt-1"><StatusChip cat={cat} size={24} className="px-4 py-1 text-xl font-extrabold" /></dd>
        </div>
        <div>
          <dt className="text-lg text-ink-soft">Pulse</dt>
          <dd className="m-0 text-xl">{r.pulse ? <><b className="tabular-nums">{r.pulse}</b> bpm</> : 'Not recorded'}</dd>
        </div>
        <div>
          <dt className="text-lg text-ink-soft">Notes</dt>
          <dd className="m-0 text-xl">{notes.length ? notes.join(' · ') : 'No notes recorded'}</dd>
        </div>
      </dl>
      {reactions?.length > 0 && (
        <div className="mt-4">
          <p className="m-0 mb-2 text-lg text-ink-soft">Family reactions</p>
          <ReactionChips list={reactions} />
        </div>
      )}
      {onReact && (
        <div className="mt-5">
          <ReactionBar reading={r} who={who} mine={mine} onReact={onReact} toast={toast} compact more={more} />
        </div>
      )}
      {onDelete && (
        <button type="button" onClick={() => onDelete(r)}
          className="mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-s2-bd bg-paper px-4 text-lg font-bold text-s2-ink transition active:scale-[.98]">
          <TrashIcon size={22} /> Delete this reading
        </button>
      )}
    </Sheet>
  )
}
