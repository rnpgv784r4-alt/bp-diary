/**
 * Decorative band at the bottom of the latest-reading panel.
 * Day: a warm sunrise over soft hills. Night: a small crescent and a few static stars.
 * Purely decorative (aria-hidden) and always below the text, never behind it.
 */
export default function SceneArt({ dark }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 360 76" preserveAspectRatio="xMidYMax slice" className="block h-[76px] w-full">
      {dark ? (
        <>
          {/* crescent */}
          <circle cx="292" cy="26" r="15" fill="#fff6d8" />
          <circle cx="300" cy="21" r="13" fill="#e1d1f0" />
          {/* a few static stars */}
          {[[252, 16, 2.2], [326, 12, 1.8], [268, 40, 1.6], [338, 38, 2]].map(([x, y, r]) => (
            <path key={x} fill="#fff6d8" d={`M${x} ${y - r * 2.2} L${x + r * .6} ${y - r * .6} L${x + r * 2.2} ${y} L${x + r * .6} ${y + r * .6} L${x} ${y + r * 2.2} L${x - r * .6} ${y + r * .6} L${x - r * 2.2} ${y} L${x - r * .6} ${y - r * .6} Z`} />
          ))}
          <path d="M0 58 C60 40 110 62 170 52 S280 36 360 54 V76 H0 Z" fill="#c6aee3" />
          <path d="M0 66 C70 54 140 72 210 62 S310 56 360 64 V76 H0 Z" fill="#a98bd2" />
        </>
      ) : (
        <>
          {/* sun with short rays */}
          <g stroke="#f3a64a" strokeWidth="3" strokeLinecap="round">
            {[-60, -30, 0, 30, 60].map((a) => {
              const r1 = 24, r2 = 32, cx = 300, cy = 50
              const rad = ((a - 90) * Math.PI) / 180
              return <line key={a} x1={cx + r1 * Math.cos(rad)} y1={cy + r1 * Math.sin(rad)} x2={cx + r2 * Math.cos(rad)} y2={cy + r2 * Math.sin(rad)} />
            })}
          </g>
          <circle cx="300" cy="50" r="19" fill="#ffc35c" />
          <path d="M0 58 C60 42 120 64 180 52 S290 40 360 56 V76 H0 Z" fill="#ffd2ae" />
          <path d="M0 66 C80 56 150 74 220 62 S320 58 360 66 V76 H0 Z" fill="#f6ae86" />
        </>
      )}
    </svg>
  )
}
