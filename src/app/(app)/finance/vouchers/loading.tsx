export default function Loading() {
  return (
    <div className="animate-pulse p-6">
      <div className="mb-4 h-8 w-56 rounded bg-black/10" />
      <div className="mb-4 flex gap-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-8 w-24 rounded-lg bg-black/5" />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-16 rounded-2xl border border-black/5 bg-white shadow-sm" />
        ))}
      </div>
    </div>
  );
}
