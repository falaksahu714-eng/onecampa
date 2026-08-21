import { cn } from "@/lib/utils";
import * as React from "react";

export function Button({
  className, variant = "solid", size = "md", ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "solid" | "outline" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition disabled:opacity-50 disabled:pointer-events-none";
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

const STATUS_STYLES: Record<string, string> = {
  raised: "bg-amber-100 text-amber-800",
  certified: "bg-blue-100 text-blue-800",
  passed: "bg-green-100 text-green-800",
  returned: "bg-red-100 text-red-800",
};
export function StatusBadge({ status }: { status: string }) {
  return <Badge className={STATUS_STYLES[status] || "bg-gray-100 text-gray-700"}>{status}</Badge>;
}
