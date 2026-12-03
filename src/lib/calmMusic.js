// Gentle background music for the Evening Blessing, made live with Web Audio.
// No audio files to download, nothing from other websites, works offline.

const CHORDS = [
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
  [110.0, 164.81, 261.63, 329.63], // Am7
  [87.31, 174.61, 220.0, 329.63], //  Fmaj7
  [98.0, 146.83, 246.94, 293.66], //  G6
]
const BELLS = [523.25, 587.33, 659.25, 783.99, 880.0] // C major pentatonic
const CHORD_SECONDS = 8
const VOLUME = 0.14

let ctx = null
let master = null
let timers = []
let playing = false

function pad(freqs, at, length) {
  for (const f of freqs) {
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = f
    osc.detune.value = (Math.random() - 0.5) * 8
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.18, at + 3)
    g.gain.setValueAtTime(0.18, at + length - 1)
    g.gain.linearRampToValueAtTime(0, at + length + 2.5)
    osc.connect(g).connect(master)
    osc.start(at)
    osc.stop(at + length + 3)
  }
}

function bell(at) {
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.value = BELLS[Math.floor(Math.random() * BELLS.length)]
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(0.07, at + 0.05)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 4)
  osc.connect(g).connect(master)
  osc.start(at)
  osc.stop(at + 4.2)
}

function loop(i) {
  if (!playing) return
  const now = ctx.currentTime + 0.05
  pad(CHORDS[i % CHORDS.length], now, CHORD_SECONDS)
  for (let t = 1 + Math.random() * 2; t < CHORD_SECONDS; t += 2.5 + Math.random() * 2.5) {
    if (Math.random() < 0.7) bell(now + t)
  }
  timers.push(setTimeout(() => loop(i + 1), CHORD_SECONDS * 1000))
}

/** Starts the music. Resolves true if sound is actually playing. */
export async function startCalmMusic() {
  if (playing) return true
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return false
  try {
    // Lets the iPhone play this even when the side switch is on silent.
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
    if (!ctx) {
      ctx = new AC()
      master = ctx.createGain()
      const soften = ctx.createBiquadFilter()
      soften.type = 'lowpass'
      soften.frequency.value = 1400
      master.connect(soften).connect(ctx.destination)
    }
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 600))])
    if (ctx.state !== 'running') return false
    playing = true
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setValueAtTime(0, ctx.currentTime)
    master.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + 4)
    loop(0)
    return true
  } catch {
    return false
  }
}

/** Fades the music out over about 1.5 seconds. */
export function stopCalmMusic() {
  if (!playing || !ctx) return
  playing = false
  timers.forEach(clearTimeout)
  timers = []
  const t = ctx.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setValueAtTime(master.gain.value, t)
  master.gain.linearRampToValueAtTime(0, t + 1.5)
  setTimeout(() => { if (!playing) ctx.suspend().catch(() => {}) }, 1700)
}
