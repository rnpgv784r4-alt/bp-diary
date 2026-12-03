export default function StreakBadge({ streak, best, todayDone }) {
  const sub = todayDone
    ? 'Both readings done today. Wonderful! 🎉'
    : best > streak
      ? `Your best is ${best} days. Log both readings to keep going.`
      : 'Log both readings today to grow your streak.'
  return (
    <div role="status" className="mb-5 flex items-center gap-4 rounded-3xl border-2 border-[#e0c27a] bg-gradient-to-br from-[#fff8e6] to-[#ffefc7] p-4">
      <div className="flex size-16 shrink-0 items-center justify-center rounded-full bg-white text-3xl shadow-sm" aria-hidden="true">
        {streak > 0 ? '🔥' : '🌱'}
      </div>
      <div>
        <p className="m-0 text-lg font-extrabold leading-tight text-[#5c3d00]">
          <span className="text-3xl">{streak}</span> {streak === 1 ? 'day' : 'days'} in a row
        </p>
        <p className="m-0 text-base text-[#5c3d00]">{sub}</p>
      </div>
    </div>
  )
}
