import { useEffect, useState } from 'react'
import { fetchSharedRecipe } from '../lib/sharedRecipe.js'
import { factRows, hasFacts } from '../lib/recipes.js'
import { makeRecipePdf } from '../lib/recipePdf.js'
import { deliverPdf, isTouchPhone } from '../lib/share.js'
import { PrintIcon, SparkleIcon } from './Icons.jsx'
import { btnPrimary } from './ui.js'

/**
 * A recipe someone shared (Lee, Dec 14): opened from a …/?recipe=<id> link, before anything else, so the person
 * sees the dish first and can then explore BP Diary. Shows no one's name; only the dish was shared.
 */
export default function SharedRecipe({ id, onExplore }) {
  const [r, setR] = useState(undefined) // undefined = loading, null = not found
  const [note, setNote] = useState('')
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    let on = true
    fetchSharedRecipe(id).then((x) => { if (on) setR(x) }).catch(() => { if (on) setR(null) })
    return () => { on = false }
  }, [id])

  const print = async () => {
    setPrinting(true)
    try {
      if (isTouchPhone()) setNote('In the menu that opens, choose Print.')
      await deliverPdf(await makeRecipePdf(r, r.photo ? { src: r.photo } : null), { title: r.title, openOnComputer: true })
    } catch { setNote('Sorry, the recipe couldn’t be printed. Please try again.') } finally { setPrinting(false) }
  }

  return (
    <div className="fixed inset-0 z-[66] overflow-y-auto bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" data-testid="shared-recipe">
      <main className="mx-auto flex min-h-full max-w-xl flex-col gap-4 px-5 py-5">
        <div className="flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width="44" height="44" className="size-11 rounded-xl shadow-sm" />
          <p className="m-0 text-base font-bold text-sage-ink">A recipe from BP Diary</p>
        </div>

        {r === undefined && <p className="m-0 text-lg">Opening the recipe…</p>}
        {r === null && (
          <>
            <h1 className="m-0 text-[1.75rem] leading-tight">This recipe isn’t available</h1>
            <p className="m-0 text-lg">The link may be cut off. You can still look around BP Diary.</p>
          </>
        )}
        {r && (
          <article aria-labelledby="shared-h" className="flex flex-col gap-3">
            <h1 id="shared-h" className="m-0 text-[1.75rem] leading-tight">{r.title}</h1>
            {r.photo && (
              <div className="relative">
                <img src={r.photo} alt={r.ai ? `${r.title}, as pictured by AI` : `A dish like ${r.title}`} className="aspect-[4/3] w-full rounded-2xl bg-line object-cover"
                  onError={(e) => { e.currentTarget.parentElement.style.display = 'none' }} />
                {r.ai && (
                  <span role="img" aria-label="Picture made by AI" title="Picture made by AI"
                    className="absolute bottom-1 right-1 flex size-[min(3.25rem,13vw)] items-center justify-center text-white [filter:drop-shadow(0_1px_1.5px_rgb(0_0_0/.7))_drop-shadow(0_0_8px_rgb(0_0_0/.45))]">
                    <SparkleIcon size={40} className="size-[92%]" />
                  </span>
                )}
              </div>
            )}
            <button type="button" onClick={print} disabled={printing} data-testid="shared-print"
              className="-ml-1 inline-flex min-h-11 items-center gap-2 self-start whitespace-nowrap rounded-full px-1 text-lg font-bold text-sage-ink active:opacity-70">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-ink shadow-sm ring-1 ring-line-strong/60">
                <PrintIcon size={20} className="size-[55%]" />
              </span>
              {printing ? 'Making the page…' : 'Print recipe'}
            </button>
            {note && <p role="status" className="m-0 text-base text-ink-soft">{note}</p>}
            {r.summary && <p className="m-0 text-lg">{r.summary}</p>}
            <p className="m-0 text-lg font-bold">
              About {r.sodiumMg} mg sodium{r.carbsG != null && ` · ${r.carbsG} g carbs`} per serving · Serves {r.servings} · {r.minutes} min
            </p>
            <h2 className="m-0 mt-2 text-xl font-extrabold">Ingredients</h2>
            <ul className="m-0 list-disc space-y-1 pl-6 text-lg">
              {r.ingredients.map((i, n) => <li key={n}>{[i.amount, i.item].filter(Boolean).join(' ')}</li>)}
            </ul>
            <h2 className="m-0 mt-2 text-xl font-extrabold">How to cook it</h2>
            <ol className="m-0 list-decimal space-y-2 pl-7 text-lg marker:font-bold">{r.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
            {hasFacts(r) && (
              <>
                <h2 className="m-0 mt-2 text-xl font-extrabold">Nutrition Facts (estimated, per serving)</h2>
                <dl className="m-0 rounded-2xl border-2 border-line bg-card p-4">
                  {factRows(r).filter((x) => !x.hide && x.value).map((x) => (
                    <div key={x.key} className={`flex justify-between gap-3 py-0.5 text-lg ${x.indent ? 'pl-4' : 'font-bold'}`}>
                      <dt className="min-w-0">{x.label}</dt><dd className="m-0 shrink-0 whitespace-nowrap tabular-nums">{x.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            <p className="m-0 text-base text-ink-soft">Amounts and nutrition are estimates. Check with your doctor or dietitian before changing your diet.</p>
          </article>
        )}

        <div className="mt-2 rounded-3xl bg-card p-5 elev">
          <p className="m-0 text-xl font-extrabold">Want more recipes like this?</p>
          <p className="m-0 mt-1 text-lg">BP Diary is a free, simple diary for your blood pressure, with heart-healthy recipes every week.</p>
          <button type="button" className={`${btnPrimary} mt-4`} onClick={onExplore} data-testid="shared-explore">Explore BP Diary</button>
        </div>
      </main>
    </div>
  )
}
