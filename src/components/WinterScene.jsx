/**
 * "Winter lake" look (Lee, Dec 28, 2026): his two winter watercolors behind the same layout as Fishing trip.
 * By day a cardinal looks around, pecks and flutters, and snow falls steadily. At night an owl tilts its head and blinks,
 * and now and then spreads its wings and ruffles; the northern lights travel along their bands and light snow falls.
 *
 * Every layer sits in one box that covers the screen like the painting does, so positions are percentages of the
 * painting (852 × 1846). The pictures, positions and keyframes are generated together (src/winter.gen.css) from the
 * same code as the previews Lee approved. Motion is transforms and opacity only (no masks: the iPhone lesson); it
 * pauses when the app is in the background and stops with Reduce Motion. Decorative only: hidden from VoiceOver.
 */
import '../winter.gen.css'

const base = import.meta.env.BASE_URL || './'
const pic = (name) => `${base}scenes/winter-${name}.webp`
const Img = ({ name, className }) => <img src={pic(name)} alt="" className={className} decoding="async" draggable="false" />

function Snow({ when }) {
  return (
    <div className={`wn-snow ${when}`}>
      {[1, 2, 3].map((k) => (
        <div key={k} className={`wn-sway s${k}`}>
          <div className={`wn-fall s${k}`} style={{ backgroundImage: `url(${pic(`snow-${when}-${k}`)})` }} />
        </div>
      ))}
    </div>
  )
}

export default function WinterScene({ night }) {
  return (
    <div className={`fish-scene winter-scene ${night ? 'is-night' : 'is-day'}`} aria-hidden="true" data-testid="winter-scene">
      <div className="winter-box">
        <Img name={night ? 'night' : 'day'} className="winter-img" />
        {night ? (
          <>
            <Img name="aurora-1" className="wn-aurora a" />
            <Img name="aurora-2" className="wn-aurora b" />
            <Img name="aurora-3" className="wn-aurora c" />
            {/* The owl at rest: its body puffs, its wing shifts, its head tilts and blinks */}
            <div className="wn-owl">
              <div className="wn-owl-g">
                <Img name="owl-base" className="wn-owl-base" />
                <Img name="owl-body" className="wn-owl-body" />
                <Img name="owl-wing" className="wn-owl-wing" />
                <div className="wn-owl-head"><Img name="owl-head" /><Img name="owl-shut" className="wn-owl-shut" /></div>
              </div>
            </div>
            {/* Now and then: wings half open, then spread wide, a ruffle, and folded again */}
            <Img name="owl-half" className="wn-owl-half" />
            <Img name="owl-spread" className="wn-owl-spread" />
          </>
        ) : (
          <div className="wn-card">
            <Img name="card-body" className="wn-card-body" />
            <Img name="card-wing" className="wn-card-wing" />
            <Img name="card-head" className="wn-card-head" />
          </div>
        )}
        <Snow when={night ? 'night' : 'day'} />
      </div>
    </div>
  )
}
