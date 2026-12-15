import { ChevronIcon, DoctorIcon, MeIcon, ShareIcon } from './Icons.jsx'
import Sheet from './Sheet.jsx'

/** One place for every way to share: doctor report, family sharing, or the app link. */
export default function ShareSheet({ onClose, onDoctor, onFamily, onApp, familyAvailable, readOnly }) {
  const Row = ({ Icon, title, note, onClick }) => (
    <button type="button" onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-line bg-card px-4 py-3 text-left transition active:scale-[.98]">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sunk text-ink" aria-hidden="true"><Icon size={24} /></span>
      <span className="flex-1">
        <span className="block text-xl font-bold">{title}</span>
        <span className="block text-base text-ink-soft">{note}</span>
      </span>
      <ChevronIcon size={22} className="shrink-0 text-ink-soft" />
    </button>
  )
  return (
    <Sheet title="Share readings" onClose={onClose} labelId="share-h">
      <div className="space-y-2">
        <Row Icon={DoctorIcon} title="Report for the doctor" note="A PDF for MyChart or your visit, a summary to copy, or a printout" onClick={onDoctor} />
        {familyAvailable && !readOnly && (
          <Row Icon={MeIcon} title="Share with family" note="Let family see readings on their device (view only)" onClick={onFamily} />
        )}
        <Row Icon={ShareIcon} title="Share this app" note="Sends only the app link, never your readings" onClick={onApp} />
      </div>
    </Sheet>
  )
}
