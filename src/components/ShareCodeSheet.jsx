import { familyCodeText, shareText } from '../lib/share.js'
import { CheckIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'
import { btnPrimary } from './ui.js'

/**
 * Shown only when the phone wouldn't open the second share sheet by itself
 * (iPhones need a fresh tap for each share). One tap sends the code.
 */
export default function ShareCodeSheet({ code, toast, onClose }) {
  async function send() {
    const r = await shareText('My BP Diary family code', familyCodeText(code))
    if (r === 'shared' || r === 'copied') {
      toast(r === 'shared' ? 'Invite and code sent' : 'Code copied. Paste it into a second message.')
      onClose()
    } else if (r === 'failed') toast('Couldn’t open sharing. Please try again.')
  }

  return (
    <Sheet title="Now send the code" onClose={onClose} labelId="sharecode-h">
      <p className="m-0 mb-2 flex items-center gap-2 text-lg font-bold text-ok-ink">
        <CheckIcon size={22} /> Invite sent
      </p>
      <p className="mb-4 text-lg text-ink-soft">
        Your device needs one more tap to send the code. Send it to the same person:{' '}
        <b className="whitespace-nowrap tracking-wider text-ink">{code}</b>
      </p>
      <button type="button" className={btnPrimary} onClick={send}>Send the code</button>
    </Sheet>
  )
}
