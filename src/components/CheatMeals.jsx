import Fold from './Fold.jsx'
import Rich from './Rich.jsx'
import { btnSecondary } from './ui.js'
import { CHEAT_RULES, CHEAT_TOP, cheatToday } from '../lib/cheatMeal.js'

/**
 * Cheat meal guidance on Meals (Lee, Dec 22, 2026, from Mom's doctor visit): simple rules she and the family can
 * both see, with today's latest reading on top so "above 140, go easy" is answered at a glance. Guidance, not a hard rule.
 */
export default function CheatMeals({ readings, readOnly, who, onLog }) {
  const { level, reading } = cheatToday(readings, new Date())
  const your = readOnly ? (who ? `${who}’s` : 'Their') : 'Your'
  const tone = level === 'easy' ? 'border-s2-bd bg-s2-bg text-s2-ink' : level === 'ok' ? 'border-ok-bd bg-ok-bg text-ok-ink' : 'border-line bg-sunk text-ink'
  return (
    <Fold id="meals-cheat" headingId="meals-cheat-h" icon="🍽️" level={3} className="mb-3 mt-4" bodyClass="px-5 pb-5"
      title="Cheat meal guidance" summary="One at a time, then eat clean for 2 to 3 days">
      <div className={`mt-4 rounded-2xl border-2 p-4 ${tone}`} role="status" data-testid="cheat-today">
        {level === 'none' ? (
          <p className="m-0 text-lg font-bold">No reading yet today. {readOnly ? 'A reading comes first.' : 'Take one before a cheat meal.'}</p>
        ) : (
          <>
            <p className="m-0 text-lg font-bold">{your} latest reading today: <span className="whitespace-nowrap tabular-nums">{reading.sys}/{reading.dia}</span></p>
            <p className="m-0 mt-1 text-lg">
              {level === 'easy' ? `The top number is above ${CHEAT_TOP}. Go easy today.` : `The top number is not above ${CHEAT_TOP}. One cheat meal is OK today.`}
            </p>
          </>
        )}
      </div>
      {!readOnly && onLog && (
        <button type="button" className={`${btnSecondary} mt-3`} onClick={onLog} data-testid="cheat-log">Take a reading</button>
      )}
      <ul className="m-0 mt-4 list-disc space-y-2 pl-6 text-lg" data-testid="cheat-rules">
        {CHEAT_RULES.map((t) => <li key={t}><Rich text={t} /></li>)}
      </ul>
      <p className="m-0 mt-4 text-base leading-snug text-ink-soft" data-testid="cheat-note">
        Guidance, not a hard rule. Always follow your own doctor’s advice.
      </p>
    </Fold>
  )
}
