export default function Loading() {
  return (
    <div className="animate-pulse p-6">
      <div className="mb-4 h-8 w-48 rounded bg-black/10" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 rounded-xl border border-black/5 bg-white shadow-sm" />
          ))}
        </div>
        <div className="min-h-[60vh] rounded-2xl border border-black/5 bg-white shadow-sm" />
      </div>
    </div>
  );
}
