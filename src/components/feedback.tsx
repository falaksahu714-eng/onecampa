"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Button, Input } from "@/components/ui";

/* ------------------------------------------------------------------ *
 * Toasts — non-blocking, auto-dismissing notifications (top-right).
 * ------------------------------------------------------------------ */
type ToastKind = "success" | "error" | "info";
interface Toast { id: number; kind: ToastKind; msg: string }

interface ToastApi {
  success: (msg: string) => void;
  error: (msg: string) => void;
  info: (msg: string) => void;
}
const ToastCtx = createContext<ToastApi | null>(null);

const TOAST_STYLE: Record<ToastKind, string> = {
  success: "border-green-200 bg-green-50 text-green-800",
  error: "border-red-200 bg-red-50 text-red-800",
  info: "border-black/10 bg-white text-black/80",
};
const TOAST_ICON: Record<ToastKind, string> = { success: "✓", error: "⚠", info: "ℹ" };

export function useToast(): ToastApi {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used within <Providers>");
  return ctx;
}

/* ------------------------------------------------------------------ *
 * Confirm — a styled async confirm() replacement.
 *   const confirm = useConfirm();
 *   if (await confirm({ title, body, danger })) { ... }
 * ------------------------------------------------------------------ */
interface ConfirmOpts { title: string; body?: string; confirmText?: string; cancelText?: string; danger?: boolean }
type ConfirmFn = (opts: ConfirmOpts) => Promise<boolean>;
const ConfirmCtx = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmCtx);
  if (!ctx) throw new Error("useConfirm must be used within <Providers>");
  return ctx;
}

/* ------------------------------------------------------------------ *
 * Prompt — a styled async prompt() replacement that returns the text.
 *   const prompt = usePrompt();
 *   const name = await prompt({ title: "Task name" });
 *   if (name) { ... }   // null = cancelled
 * ------------------------------------------------------------------ */
interface PromptOpts { title: string; label?: string; placeholder?: string; defaultValue?: string; confirmText?: string; multiline?: boolean }
type PromptFn = (opts: PromptOpts) => Promise<string | null>;
const PromptCtx = createContext<PromptFn | null>(null);

export function usePrompt(): PromptFn {
  const ctx = useContext(PromptCtx);
  if (!ctx) throw new Error("usePrompt must be used within <Providers>");
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  // toasts
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const push = useCallback((kind: ToastKind, msg: string) => {
    const id = nextId.current++;
    setToasts((t) => [...t, { id, kind, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);
  const toastApi = useRef<ToastApi>({
    success: (m) => push("success", m),
    error: (m) => push("error", m),
    info: (m) => push("info", m),
  }).current;

  // confirm
  const [confirmState, setConfirmState] = useState<ConfirmOpts | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const confirm = useCallback<ConfirmFn>((opts) => {
    setConfirmState(opts);
    return new Promise<boolean>((resolve) => { resolver.current = resolve; });
  }, []);
  const settle = (v: boolean) => { setConfirmState(null); resolver.current?.(v); resolver.current = null; };

  // prompt
  const [promptState, setPromptState] = useState<PromptOpts | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const promptResolver = useRef<((v: string | null) => void) | null>(null);
  const prompt = useCallback<PromptFn>((opts) => {
    setPromptValue(opts.defaultValue ?? "");
    setPromptState(opts);
    return new Promise<string | null>((resolve) => { promptResolver.current = resolve; });
  }, []);
  const settlePrompt = (v: string | null) => { setPromptState(null); promptResolver.current?.(v); promptResolver.current = null; };

  return (
    <ToastCtx.Provider value={toastApi}>
      <ConfirmCtx.Provider value={confirm}>
        <PromptCtx.Provider value={prompt}>
        {children}

        {/* toast stack */}
        <div className="no-print pointer-events-none fixed right-4 top-4 z-[100] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-2">
          {toasts.map((t) => (
            <div key={t.id}
              className={`pointer-events-auto flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium shadow-lg ${TOAST_STYLE[t.kind]}`}
              role="status">
              <span className="mt-0.5 shrink-0">{TOAST_ICON[t.kind]}</span>
              <span className="flex-1 break-words">{t.msg}</span>
              <button onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
                className="shrink-0 opacity-50 transition hover:opacity-100" aria-label="Dismiss">✕</button>
            </div>
          ))}
        </div>

        {/* confirm dialog */}
        {confirmState && (
          <div className="no-print fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4" onClick={() => settle(false)}>
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-bold text-forest-dark">{confirmState.title}</h3>
              {confirmState.body && <p className="mt-1 text-sm text-black/60">{confirmState.body}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="outline" onClick={() => settle(false)}>{confirmState.cancelText ?? "Cancel"}</Button>
                <Button variant={confirmState.danger ? "danger" : "solid"} onClick={() => settle(true)} autoFocus>
                  {confirmState.confirmText ?? "Confirm"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* prompt dialog */}
        {promptState && (
          <div className="no-print fixed inset-0 z-[110] flex items-center justify-center bg-black/40 p-4" onClick={() => settlePrompt(null)}>
            <form className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => { e.preventDefault(); settlePrompt(promptValue.trim() || null); }}>
              <h3 className="font-bold text-forest-dark">{promptState.title}</h3>
              {promptState.label && <p className="mb-2 mt-1 text-sm text-black/60">{promptState.label}</p>}
              {promptState.multiline ? (
                <textarea autoFocus value={promptValue} onChange={(e) => setPromptValue(e.target.value)} rows={3} placeholder={promptState.placeholder}
                  className="mt-1 w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20" />
              ) : (
                <Input autoFocus value={promptValue} onChange={(e) => setPromptValue(e.target.value)} placeholder={promptState.placeholder} className="mt-1" />
              )}
              <div className="mt-5 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => settlePrompt(null)}>Cancel</Button>
                <Button type="submit">{promptState.confirmText ?? "OK"}</Button>
              </div>
            </form>
          </div>
        )}
        </PromptCtx.Provider>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
