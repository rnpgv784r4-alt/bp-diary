import { useEffect, useRef, useState } from 'react'
import { CameraIcon } from './Icons.jsx'
import { btnPrimary, btnSecondary } from './ui.js'

const CAM_ALWAYS = 'bpdiary.camAlways' // she chose "Always allow": skip BP Diary's camera question from then on

/**
 * The scan area at the top of her medicines (Lee's tests with Mom, Dec 7):
 *   Tip: good light...
 *   [ camera window ]             "Tap to scan" in the middle; nothing on top once it's on
 *   Hold your pill bottle up to the camera.
 *   [ Take picture ]              the shutter, right under the picture (only while the camera is on)
 * If the camera can't start, the window offers "Use the phone's camera instead" (the photo picker).
 * The camera never turns on by itself (Lee, Dec 7: the phone's question on every Doctor visit was
 * annoying). The window shows a big "Tap to scan" button. Tapping it asks "BP Diary wants to use your
 * camera" with Always allow / Allow once / Not now. After Always allow, tapping Tap to scan turns the
 * camera on straight away. (The iPhone's own question can't be changed or turned off by the app.)
 */
export default function LiveCam({ active, onShot, onPick }) {
  const videoRef = useRef(null)
  const [state, setState] = useState('idle') // 'idle' | 'ask' | 'starting' | 'live' | 'off'
  const [want, setWant] = useState(false)
  const tapToScan = () => {
    if (readAlways()) setWant(true)
    else setState('ask')
  }
  const allow = (always) => {
    if (always) {
      try { localStorage.setItem(CAM_ALWAYS, '1') } catch { /* private mode */ }
    }
    setWant(true)
  }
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
  const off = active && state === 'off'
  return (
    <div className="space-y-3" data-testid="live-cam">
      <p className="m-0 text-base text-ink-soft" data-testid="photo-tip">Tip: good light, with the label <b>a hand&rsquo;s length away</b>.</p>

      {/* No label reader here (no internet setup): the plain photo button, as before. */}
      {!active && (
        <button type="button" className={btnPrimary} onClick={onPick}>
          <CameraIcon size={24} /> Take picture of pill bottle
        </button>
      )}

      {active && state === 'ask' && (
        <div className="rounded-2xl border-2 border-brand bg-card p-4" role="dialog" aria-labelledby="cam-ask-h" data-testid="live-cam-ask">
          <p id="cam-ask-h" className="m-0 text-xl font-extrabold">BP Diary wants to use your camera</p>
          <p className="m-0 mt-1 text-lg">To read the label on your pill bottle.</p>
          <div className="mt-3 space-y-3">
            <button type="button" className={btnPrimary} onClick={() => allow(true)}>Always allow</button>
            <button type="button" className={btnSecondary} onClick={() => allow(false)}>Allow once</button>
            <button type="button" className="min-h-12 w-full text-lg font-bold text-ink-soft underline" onClick={() => setState('idle')}>Not now</button>
          </div>
          <p className="m-0 mt-2 text-base text-ink-soft">Your iPhone may ask too. Tap <b>Allow</b>.</p>
        </div>
      )}
      {active && state !== 'ask' && (
        <>
          <div className="relative overflow-hidden rounded-2xl border-2 border-line bg-[#2a2228]"
            style={{ aspectRatio: '4 / 3', WebkitTouchCallout: 'none' }}>
            <video ref={videoRef} playsInline muted autoPlay className="block h-full w-full object-cover" aria-hidden="true" />
            {state === 'idle' && (
              <div className="absolute inset-0 flex items-center justify-center p-3">
                <button type="button" className={`${btnSecondary} !w-auto px-6`} onClick={tapToScan} data-testid="live-cam-tap">
                  <CameraIcon size={24} /> Tap to scan
                </button>
              </div>
            )}
            {state === 'starting' && (
              <p className="absolute inset-0 m-0 flex items-center justify-center px-4 text-center text-lg font-bold text-white">Turning on the camera…</p>
            )}
            {off && (
              <div className="absolute inset-0 flex items-center justify-center p-3" data-testid="live-cam-off">
                <button type="button" className={`${btnSecondary} !w-auto px-5`} onClick={onPick}>
                  <CameraIcon size={24} /> Use the phone&rsquo;s camera instead
                </button>
              </div>
            )}
          </div>
          {live && (
            <>
              <p className="m-0 text-center text-lg font-bold">Hold your pill bottle up to the camera.</p>
              {/* The shutter sits right under the picture, where her eyes already are (Lee, Dec 7). */}
              <button type="button" className={btnPrimary} onClick={shoot} data-testid="live-cam-shoot">
                <CameraIcon size={24} /> Take picture
              </button>
            </>
          )}
        </>
      )}
    </div>
  )
}

function readAlways() {
  try { return localStorage.getItem(CAM_ALWAYS) === '1' } catch { return false }
}
