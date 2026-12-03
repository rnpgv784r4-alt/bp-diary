export default function Toast({ message }) {
  return (
    <div role="status" aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(110px+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 print:hidden">
      {message && (
        <div className="max-w-md rounded-2xl bg-[#1b1b1b] px-5 py-3 text-center font-bold text-white shadow-lg">{message}</div>
      )}
    </div>
  )
}
