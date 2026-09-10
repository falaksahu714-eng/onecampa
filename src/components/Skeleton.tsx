import { Card } from "@/components/ui";

/** Lightweight loading placeholders so route transitions feel instant. */
export function DashboardSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="p-6">
      <div className="mb-6 h-7 w-48 animate-pulse rounded bg-black/10" />
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {Array.from({ length: cards }).map((_, i) => (
          <Card key={i} className="p-4">
            <div className="mb-2 h-4 w-20 animate-pulse rounded bg-black/10" />
            <div className="h-7 w-24 animate-pulse rounded bg-black/10" />
          </Card>
        ))}
      </div>
      <Card className="space-y-3 p-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-6 w-full animate-pulse rounded bg-black/5" />
        ))}
      </Card>
    </div>
  );
}

export function ListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="p-6">
      <div className="mb-5 h-7 w-48 animate-pulse rounded bg-black/10" />
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <Card key={i} className="h-14 animate-pulse bg-black/[.03]" />
        ))}
      </div>
    </div>
  );
}
