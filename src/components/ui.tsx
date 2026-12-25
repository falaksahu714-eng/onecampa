import { cn } from "@/lib/utils";
import * as React from "react";

export function Button({
  className, variant = "solid", size = "md", ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "solid" | "outline" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-forest/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none";
  const sizes = { sm: "px-2.5 py-1 text-xs", md: "px-4 py-2 text-sm" };
  const variants = {
    solid: "bg-forest text-white hover:bg-forest-dark",
    outline: "border border-forest/30 text-forest hover:bg-forest-tint",
    ghost: "text-forest hover:bg-forest-tint",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };
  return <button className={cn(base, sizes[size], variants[variant], className)} {...props} />;
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20",
        className
      )}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-black/5 bg-white shadow-sm", className)} {...props} />;
}

export function Badge({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", className)}>{children}</span>;
}

export function Modal({
  open, onClose, title, children, wide,
}: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[65] grid place-items-center bg-black/35 p-3 backdrop-blur-[2px] sm:p-4" onClick={onClose}>
      <div
        className={cn("flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl", wide ? "max-w-2xl" : "max-w-md")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-black/5 px-4 py-3 sm:px-5">
          <h3 className="font-bold text-forest-dark">{title}</h3>
          <button onClick={onClose} className="rounded-md px-1.5 py-0.5 text-black/40 hover:bg-black/5 hover:text-black">✕</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-black/60">{label}</span>
      {children}
    </label>
  );
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn("w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20", className)}
      {...props}
    />
  );
}

/** Inline loading spinner — inherits text color via currentColor. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("h-4 w-4 animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.37 0 0 5.37 0 12h4z" />
    </svg>
  );
}

const STATUS_STYLES: Record<string, string> = {
  raised: "bg-amber-100 text-amber-800",
  certified: "bg-blue-100 text-blue-800",
  passed: "bg-green-100 text-green-800",
  returned: "bg-red-100 text-red-800",
  cancelled: "bg-slate-200 text-slate-700",
};
export function StatusBadge({ status }: { status: string }) {
  return <Badge className={STATUS_STYLES[status] || "bg-gray-100 text-gray-700"}>{status}</Badge>;
}
