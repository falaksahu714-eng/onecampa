"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Modal, Spinner } from "@/components/ui";
import { useToast, useConfirm } from "@/components/feedback";

interface Att { path: string; name: string; type: string; size: number; uploaded_at: string; url: string | null }

export function VoucherAttachments({ voucherId, challan, canEdit, onClose }: {
  voucherId: string; challan: string; canEdit: boolean; onClose: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [atts, setAtts] = useState<Att[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch(`/api/vouchers/${voucherId}/attachments`);
    const data = await res.json();
    if (!res.ok) { toast.error(data.error || "Couldn't load attachments"); setAtts([]); return; }
    setAtts(data.attachments ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files; if (!files?.length) return;
    setBusy(true);
    const fd = new FormData();
    for (const f of Array.from(files)) fd.append("file", f);
    const res = await fetch(`/api/vouchers/${voucherId}/attachments`, { method: "POST", body: fd });
    const data = await res.json();
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) { toast.error(data.error || "Upload failed"); return; }
    setAtts(data.attachments ?? []);
    toast.success("Attached");
  }

  async function remove(a: Att) {
    if (!(await confirm({ title: "Remove attachment?", body: a.name, confirmText: "Remove", danger: true }))) return;
    setBusy(true);
    const res = await fetch(`/api/vouchers/${voucherId}/attachments`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: a.path }) });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) { toast.error(data.error || "Couldn't remove"); return; }
    setAtts(data.attachments ?? []);
  }

  const isImg = (t: string) => t.startsWith("image/");

  return (
    <Modal open onClose={onClose} title={`Attachments · ${challan}`} wide>
      <div className="space-y-3">
        {canEdit && (
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={upload} />
            <Button disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? "Uploading…" : "⬆ Add bill / document"}</Button>
            <span className="text-xs text-black/40">Images or PDF · up to 25 MB each</span>
          </div>
        )}

        {atts === null ? (
          <div className="grid place-items-center py-10"><Spinner /></div>
        ) : atts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/10 p-8 text-center text-sm text-black/40">No attachments yet.</div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {atts.map((a) => (
              <div key={a.path} className="group relative overflow-hidden rounded-xl border border-black/10 bg-black/[0.02]">
                <a href={a.url ?? "#"} target="_blank" rel="noreferrer" className="block">
                  {isImg(a.type) && a.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.url} alt={a.name} className="h-32 w-full object-cover" />
                  ) : (
                    <div className="flex h-32 w-full items-center justify-center text-4xl">📄</div>
                  )}
                  <div className="truncate px-2 py-1.5 text-[11px] text-black/60" title={a.name}>{a.name}</div>
                </a>
                {canEdit && (
                  <button onClick={() => remove(a)} disabled={busy}
                    className="absolute right-1 top-1 rounded-full bg-white/90 px-1.5 text-red-500 opacity-0 shadow transition group-hover:opacity-100">✕</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
