import { Card } from "@/components/ui";

export function Stub({ title, note }: { title: string; note: string }) {
  return (
    <div className="p-6">
      <h1 className="mb-4 text-2xl font-extrabold text-forest-dark">{title}</h1>
      <Card className="p-8 text-center">
        <div className="mb-2 text-4xl">🚧</div>
        <p className="text-sm text-black/50">{note}</p>
      </Card>
    </div>
  );
}
