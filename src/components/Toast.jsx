export default function Toast({ message }) {
  return (
    <div role="status" aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(120px+env(safe-area-inset-bottom))] z-[70] flex justify-center px-4 print:hidden">
      {message && (
        <div className="max-w-md rounded-2xl bg-ink px-5 py-3 text-center font-bold text-paper shadow-lg">{message}</div>
      )}
    </div>
  )
}
