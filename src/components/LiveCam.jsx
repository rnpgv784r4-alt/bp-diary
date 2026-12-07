import { useEffect, useRef, useState } from 'react'
import { CameraIcon } from './Icons.jsx'
import { btnPrimary, btnSecondary } from './ui.js'

const CAM_OK = 'bpdiary.camOK' // set once the camera has worked, so it turns on by itself after that

/**
 * The scan area at the top of her medicines (Lee's tests with Mom, Dec 7):
 *   [ Take picture of pill bottle ]  one big button (from the live view; opens the phone's camera when the live view is off)
 *   Tip: good light...
 *   [ live camera window ]        nothing on top of it, so the bottle isn't covered
 *   Hold your pill bottle up to the camera.
 * The very first time, the window has a "Turn on the camera" button and says the phone will ask,
 * so the phone's permission question doesn't come out of nowhere. After the camera has worked once,
 * it turns on by itself whenever this shows. If it can't start, the button opens the photo picker.
 */
export default function LiveCam({ active, onShot, onPick }) {
  const videoRef = useRef(null)
  const [state, setState] = useState(() => (readOk() ? 'starting' : 'ask')) // 'ask' | 'starting' | 'live' | 'off'
  const [want, setWant] = useState(readOk)
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.hidden)

  // Stop the camera when the app is in the background.
  useEffect(() => {
    const vis = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])

  useEffect(() => {
    if (!active || hidden || !want) return undefined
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
        try { localStorage.setItem(CAM_OK, '1') } catch { /* private mode */ }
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
  }, [active, hidden, want])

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

  const live = active && state === 'live'
  return (
    <div className="space-y-3" data-testid="live-cam">
      {live ? (
        <button type="button" className={btnPrimary} onClick={shoot} data-testid="live-cam-shoot">
          <CameraIcon size={24} /> Take picture of pill bottle
        </button>
      ) : (
        <button type="button" className={btnPrimary} onClick={onPick}>
          <CameraIcon size={24} /> Take picture of pill bottle
        </button>
      )}
      <p className="m-0 text-base text-ink-soft" data-testid="photo-tip">Tip: good light, with the label <b>a hand&rsquo;s length away</b>.</p>

      {active && state !== 'off' && (
        <>
          <div className="relative overflow-hidden rounded-2xl border-2 border-line bg-[#2a2228]"
            style={{ aspectRatio: '4 / 3', WebkitTouchCallout: 'none' }}>
            <video ref={videoRef} playsInline muted autoPlay className="block h-full w-full object-cover" aria-hidden="true" />
            {state === 'ask' && (
              <div className="absolute inset-0 flex items-center justify-center p-3" data-testid="live-cam-ask">
                <button type="button" className={`${btnSecondary} !w-auto px-6`} onClick={() => setWant(true)}>Turn on the camera</button>
              </div>
            )}
            {state === 'starting' && (
              <p className="absolute inset-0 m-0 flex items-center justify-center px-4 text-center text-lg font-bold text-white">Turning on the camera…</p>
            )}
          </div>
          {live && <p className="m-0 text-center text-lg font-bold">Hold your pill bottle up to the camera.</p>}
          {state === 'ask' && <p className="m-0 text-center text-lg">Your phone will ask to use the camera. Tap <b>Allow</b>.</p>}
        </>
      )}
      {active && state === 'off' && (
        <p className="m-0 text-base text-ink-soft" data-testid="live-cam-off">The camera view is off, so <b>Take picture of pill bottle</b> opens your phone&rsquo;s camera instead.</p>
      )}
    </div>
  )
}

function readOk() {
  try { return localStorage.getItem(CAM_OK) === '1' } catch { return false }
}
