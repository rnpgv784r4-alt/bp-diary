import { useEffect, useRef, useState } from 'react'
import { CameraIcon } from './Icons.jsx'
import { btnPrimary } from './ui.js'

/**
 * Live camera window under "Scan a pill bottle" (Lee's test with Mom, Dec 7: she held the bottle
 * up to the phone without tapping anything). The camera turns on by itself while this shows, so
 * she sees her bottle; one big button under it takes the photo.
 * If the camera can't start (no camera, or she said no), the window explains and the
 * "Scan a pill bottle" button above still works.
 */
export default function LiveCam({ active, onShot }) {
  const videoRef = useRef(null)
  const [state, setState] = useState('starting') // 'starting' | 'live' | 'off'
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.hidden)

  // Stop the camera when the app is in the background.
  useEffect(() => {
    const vis = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])

  useEffect(() => {
    if (!active || hidden) return undefined
    let stream = null
    let stopped = false
    setState('starting')
    const md = navigator.mediaDevices
    if (!md?.getUserMedia) {
      setState('off')
      return undefined
    }
    md.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        const v = videoRef.current
        if (v) {
          v.srcObject = s
          v.play?.().catch(() => {})
        }
        setState('live')
      })
      .catch(() => {
        if (!stopped) setState('off')
      })
    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
      if (videoRef.current) videoRef.current.srcObject = null
    }
  }, [active, hidden])

  const shoot = () => {
    const v = videoRef.current
    if (state !== 'live' || !v || !v.videoWidth) return
    const scale = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight))
    const w = Math.round(v.videoWidth * scale)
    const h = Math.round(v.videoHeight * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d').drawImage(v, 0, 0, w, h)
    onShot(canvas.toDataURL('image/jpeg', 0.85))
  }

  if (!active) return null
  return (
    <div data-testid="live-cam">
      <div className="relative overflow-hidden rounded-2xl border-2 border-line bg-[#2a2228]"
        style={{ aspectRatio: '4 / 3', WebkitTouchCallout: 'none' }}>
        <video ref={videoRef} playsInline muted autoPlay className="block h-full w-full object-cover" aria-hidden="true" />
        {state === 'live' && (
          <p className="pointer-events-none absolute inset-x-2 top-2 m-0 rounded-xl bg-white/90 px-3 py-1.5 text-center text-lg font-bold text-ink">
            Hold your pill bottle up here
          </p>
        )}
        {state === 'starting' && (
          <p className="absolute inset-0 m-0 flex items-center justify-center px-4 text-center text-lg font-bold text-white">Turning on the camera…</p>
        )}
        {state === 'off' && (
          <p className="absolute inset-0 m-0 flex items-center justify-center px-4 text-center text-lg font-bold text-white" data-testid="live-cam-off">
            The camera is off. Tap Scan a pill bottle above.
          </p>
        )}
      </div>
      {state === 'live' && (
        <button type="button" className={`${btnPrimary} mt-3`} onClick={shoot} data-testid="live-cam-shoot">
          <CameraIcon size={24} /> Take the picture
        </button>
      )}
    </div>
  )
}
