import { useState } from 'react'
import OverviewVideo, { WatchButton } from './OverviewVideo.jsx'
import { CATEGORIES, CATEGORY_ORDER } from '../lib/bpCategories.js'
import StatusChip from './StatusChip.jsx'
import HeartAttackSigns from './HeartAttackSigns.jsx'
import { CloseIcon } from './Icons.jsx'
import { card, iconBtn } from './ui.js'

const RANGES = {
  normal: 'Top below 120 and bottom below 80',
  elevated: 'Top 120–129 and bottom below 80',
  stage1: 'Top 130–139 or bottom 80–89',
  stage2: 'Top 140 or higher, or bottom 90 or higher',
  crisis: 'Top over 180 and/or bottom over 120',
  low: 'Top below 90 or bottom below 60',
}

/** Safety, emergency and privacy information, all in one easy-to-find place.
 *  inline: inside the "About this tracker" card at the top of Me (Lee, Dec 14), so no title row or close button. */
export default function AboutTracker({ settings, onClose, inline = false }) {
  const [video, setVideo] = useState(false)
  const phone = settings.doctorPhone?.replace(/[^\d+]/g, '')
  return (
    <section aria-labelledby={inline ? 'me-about-h' : 'about-h'} className={inline ? 'pt-4' : ''}>
      {!inline && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <h1 id="about-h" tabIndex={-1} className="m-0 text-[2rem] font-extrabold leading-tight">About this tracker</h1>
          <button type="button" onClick={onClose} aria-label="Back" className={iconBtn}><CloseIcon size={22} /></button>
        </div>
      )}

      {/* The narrated overview videos from the first-open interview (Lee, Dec 14) */}
      <div className="mb-4"><WatchButton onClick={() => setVideo(true)}>Watch the overview</WatchButton></div>
      {video && <OverviewVideo onClose={() => setVideo(false)} />}

      <div className="mb-4 rounded-3xl border-2 border-cr-bd bg-s2-bg p-5 text-s2-ink max-[360px]:p-3.5">
        {/* Whole words at big text on narrow phones (no more "emergenc / y", Lee, Dec 14) */}
        <h2 className="m-0 mb-2 text-[min(1.25rem,8.4vw)] font-extrabold leading-tight [overflow-wrap:normal]">In an emergency, call 911</h2>
        <p className="m-0 text-lg">
          Call 911 right away if you have chest pain, shortness of breath, back pain, numbness or weakness,
          changes in vision, or trouble speaking.
        </p>
        <p className="m-0 mt-2 text-lg">
          If a reading is over 180 (top) or 120 (bottom): sit quietly, wait 1 minute and test again.
          If it&rsquo;s still that high, contact your doctor right away.
        </p>
        <HeartAttackSigns />
        <div className="mt-4 flex flex-wrap gap-3">
          <a href="tel:911" className="flex min-h-14 items-center rounded-2xl bg-cr-bg px-5 text-lg font-bold text-white no-underline">Call 911</a>
          {phone && (
            <a href={`tel:${phone}`} className="flex min-h-14 items-center rounded-2xl bg-brand px-5 text-lg font-bold text-on-brand no-underline">
              Call {settings.doctorName || 'my doctor'}
            </a>
          )}
        </div>
      </div>

      <div className={`${card} mb-4 max-[360px]:p-4`}>
        <h2 className="m-0 mb-3 text-xl font-extrabold">What the labels mean</h2>
        <p className="m-0 mb-3 text-lg text-ink-soft">American Heart Association categories. Numbers are in mmHg.</p>
        <ul className="m-0 list-none space-y-3 p-0">
          {CATEGORY_ORDER.map((k) => (
            <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <StatusChip cat={CATEGORIES[k]} size={20} className="px-3 py-0.5 text-lg font-bold" />
              <span className="text-lg">{RANGES[k]}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className={`${card} mb-4 max-[360px]:p-4`}>
        <h2 className="m-0 mb-2 text-xl font-extrabold">Your privacy</h2>
        <p className="m-0 text-lg">
          Readings are saved on this device. Nothing leaves it unless you turn on family sharing under Me,
          and then only people with your family code can see your readings.
        </p>
      </div>

      <p className="m-0 px-1 text-lg text-ink-soft">
        This app is for personal tracking only. It is not a substitute for professional medical advice, diagnosis,
        or treatment. Always talk with your doctor about your blood pressure.
      </p>
    </section>
  )
}
