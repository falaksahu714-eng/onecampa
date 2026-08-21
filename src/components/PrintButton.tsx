"use client";
import { Button } from "@/components/ui";

export function PrintButton() {
  return (
    <div className="no-print mb-4 flex justify-center gap-2">
      <Button onClick={() => window.print()}>🖨 Print / Save PDF</Button>
      <Button variant="outline" onClick={() => window.close()}>Close</Button>
    </div>
  );
}
