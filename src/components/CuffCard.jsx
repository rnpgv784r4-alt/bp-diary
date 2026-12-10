import { useState } from 'react'
import { fmtDayShort, fmtTime } from '../lib/dates.js'
import { btnPrimary, btnSecondary, card } from './ui.js'

/**
 * "Blood pressure cuff" card on the Me tab (diary owner only).
 * Readings from a Bluetooth cuff reach the diary through Apple Health and an iPhone Shortcut.
 * The Shortcut needs one private link, copied from here. The setup guide explains the rest.
 */
export default function CuffCard({ fam, readings, toast, onFamilySharing }) {
  const [shown, setShown] = useState(false)
  if (!fam.available) return null
  const guide = `${import.meta.env.BASE_URL || './'}cuff-guide.html`
  const last = [...readings].reverse().find((r) => typeof r.id === 'string' && r.id.startsWith('hk-'))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fam.cuffLink)
      toast('Cuff link copied. Paste it into the Shortcut.')
    } catch {
      setShown(true) // can't copy here: show it so it can be selected by hand
    }
  }

  return (
    <div className={`${card} mb-5`} id="cuff">
      <h2 id="cuff-h" className="mb-1 text-lg font-extrabold">🩺 Blood pressure cuff</h2>
      {!fam.sharing ? (
        <>
          <p className="mb-3 text-base">
            Readings from a Bluetooth cuff (like the Omron 3 Series) can show up here on their own, through Apple Health.
            This uses family sharing, so turn that on first.
          </p>
          <button type="button" className={btnSecondary} onClick={onFamilySharing}>Go to family sharing</button>
        </>
      ) : (
        <>
          <p className="mb-3 text-base">
            Readings from your cuff come in through Apple Health and an iPhone Shortcut. The guide walks through the one-time setup.
          </p>
          <p className="mb-3 rounded-2xl bg-sunk p-3 text-lg">
            {last
              ? <>Last cuff reading: <b className="tabular-nums">{last.sys}/{last.dia}</b> on {fmtDayShort(new Date(last.ts))} at {fmtTime(new Date(last.ts))}</>
              : 'No cuff readings yet.'}
          </p>
          <div className="space-y-3">
            <a className={btnPrimary} href={guide} target="_blank" rel="noopener">Open the setup guide</a>
            <button type="button" className={btnSecondary} onClick={copy} disabled={!fam.cuffLink}>Copy cuff link</button>
          </div>
          {shown && (
            <textarea readOnly aria-label="Cuff link" value={fam.cuffLink} onFocus={(e) => e.target.select()}
              className="mt-3 h-28 w-full rounded-2xl border-2 border-field-line bg-field p-3 text-base [overflow-wrap:anywhere]" />
          )}
          <p className="mt-3 mb-0 text-base text-ink-soft">
            Keep this link private, like a key. Making a new family code doesn&rsquo;t change it. Turning family sharing off stops it working.
          </p>
        </>
      )}
      <p className="mt-3 mb-0 text-base">
        Buying a new monitor? Check that it&rsquo;s on the{' '}
        <a href="https://www.validatebp.org/devices" target="_blank" rel="noopener" className="font-bold text-brand-ink underline underline-offset-4">
          validated accuracy list
        </a>{' '}
        first. An accurate cuff makes your numbers more useful to your doctor.
      </p>
    </div>
  )
}
