export default function Loading() {
  return (
    <div className="animate-pulse p-6">
      <div className="mb-4 h-8 w-40 rounded bg-black/10" />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 rounded-2xl border border-black/5 bg-white shadow-sm" />
        ))}
      </div>
      <div className="mb-4 h-10 w-full max-w-xl rounded-lg bg-black/5" />
      <div className="space-y-2.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-20 rounded-2xl border border-black/5 bg-white shadow-sm" />
        ))}
      </div>
    </div>
  );
}
