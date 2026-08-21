import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** ₹ formatting (Indian grouping), matches katghora fmt(). */
export function fmt(n: number | null | undefined): string {
  const v = Number(n || 0);
  return "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/** ₹ with Lakh/Crore suffix, matches katghora fmtL(). */
export function fmtL(n: number | null | undefined): string {
  const v = Number(n || 0);
  if (v >= 1e7) return "₹" + (v / 1e7).toFixed(2).replace(/\.00$/, "") + " Cr";
  if (v >= 1e5) return "₹" + (v / 1e5).toFixed(2).replace(/\.00$/, "") + " L";
  return fmt(v);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Number → Indian-English rupee words (ported from katghora rupeesWords). */
export function rupeesWords(num: number): string {
  num = Math.round(Number(num) || 0);
  if (num === 0) return "Rupees Zero Only";
  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number): string =>
    n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? " " + a[n % 10] : "");
  const three = (n: number): string =>
    (n >= 100 ? a[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " : "") : "") +
    (n % 100 ? two(n % 100) : "");
  let out = "";
  const crore = Math.floor(num / 1e7); num %= 1e7;
  const lakh = Math.floor(num / 1e5); num %= 1e5;
  const thou = Math.floor(num / 1e3); num %= 1e3;
  if (crore) out += three(crore) + " Crore ";
  if (lakh) out += two(lakh) + " Lakh ";
  if (thou) out += two(thou) + " Thousand ";
  if (num) out += three(num);
  return "Rupees " + out.trim().replace(/\s+/g, " ") + " Only";
}
