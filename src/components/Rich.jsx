import { boldParts } from './ui.js'

/** Text with **bold** segments. */
export default function Rich({ text }) {
  return boldParts(text).map((p, i) => (p.b ? <strong key={i}>{p.t}</strong> : <span key={i}>{p.t}</span>))
}
