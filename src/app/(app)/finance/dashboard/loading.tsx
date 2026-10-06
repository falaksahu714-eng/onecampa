export default function Loading() {
  return (
    <div className="animate-pulse p-6">
      <div className="mb-6 h-8 w-48 rounded bg-black/10" />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl border border-black/5 bg-white shadow-sm" />
        ))}
      </div>
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-56 rounded-2xl border border-black/5 bg-white shadow-sm" />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-black/5 bg-white shadow-sm" />
    </div>
  );
}
