const TIPS = [
  ['Rest quietly for ', '5 minutes', ' first.'],
  ['Keep your ', 'feet flat', ' on the floor. Don’t cross your legs.'],
  ['Rest your arm on a table so the cuff is at ', 'heart level', '.'],
  ['Put the cuff on ', 'bare skin', ', not over a sleeve.'],
  ['Use the bathroom first. A full bladder can raise the numbers.', '', ''],
  ['Skip coffee, smoking and exercise for ', '30 minutes', ' before.'],
  ['', 'Don’t talk', ' while the cuff is measuring.'],
]

export default function TipsCard() {
  return (
    <details className="group mb-5 rounded-3xl border-2 border-brand-line bg-brand-soft">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 font-extrabold">
        <span>💡 Tips for an Accurate Reading</span>
        <span className="text-base text-brand group-open:hidden">Show ▾</span>
        <span className="hidden text-base text-brand group-open:inline">Hide ▴</span>
      </summary>
      <ul className="m-0 list-disc space-y-2 pb-4 pl-11 pr-5">
        {TIPS.map(([a, b, c], i) => (
          <li key={i}>
            {a}
            {b && <strong>{b}</strong>}
            {c}
          </li>
        ))}
      </ul>
    </details>
  )
}
