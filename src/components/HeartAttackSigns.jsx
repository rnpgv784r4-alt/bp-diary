/**
 * Heart attack warning signs, from the American Heart Association.
 * Shown in About (open) and on the crisis screen (folded, so the re-test timer stays on top).
 */
const PAIN_AREAS = ['Arms (one or both)', 'Back', 'Neck', 'Jaw', 'Stomach']
const OTHER_SIGNS = ['Breaking out in a cold sweat', 'Nausea', 'Rapid or irregular heartbeat', 'Feeling unusually tired', 'Feeling lightheaded']

function SignsList() {
  return (
    <div className="text-lg">
      <p className="m-0">
        Don&rsquo;t wait to get help. Some heart attacks are sudden and intense. Others start slowly with mild pain
        or discomfort. Call 911 if you have:
      </p>
      <ul className="m-0 mt-2 list-disc space-y-2 pl-6 max-[360px]:pl-4">
        <li>
          <b>Chest discomfort</b> in the center of the chest. It can feel like uncomfortable pressure, squeezing,
          fullness or pain. It can last more than a few minutes, or go away and come back.
        </li>
        <li>
          <b>Pain or discomfort</b> in the:
          <ul className="m-0 mt-1 list-[circle] space-y-1 pl-6 max-[360px]:pl-4">{PAIN_AREAS.map((t) => <li key={t}>{t}</li>)}</ul>
        </li>
        <li><b>Shortness of breath</b>, with or without chest discomfort.</li>
        <li>
          <b>Other possible signs:</b>
          <ul className="m-0 mt-1 list-[circle] space-y-1 pl-6 max-[360px]:pl-4">{OTHER_SIGNS.map((t) => <li key={t}>{t}</li>)}</ul>
        </li>
      </ul>
      <p className="m-0 mt-2 text-base opacity-80">From the American Heart Association.</p>
    </div>
  )
}

export default function HeartAttackSigns({ folded = false }) {
  if (!folded) {
    return (
      <div className="mt-4">
        <h3 className="m-0 mb-2 text-xl font-extrabold">Heart attack warning signs</h3>
        <SignsList />
      </div>
    )
  }
  return (
    <details className="rounded-3xl border-2 border-cr-bd bg-s2-bg p-5 text-s2-ink">
      <summary className="flex min-h-12 cursor-pointer items-center text-xl font-extrabold">Heart attack warning signs</summary>
      <div className="mt-3"><SignsList /></div>
    </details>
  )
}
