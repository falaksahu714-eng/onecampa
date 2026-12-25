"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/feedback";

interface Att { path: string; name: string; type: string; size: number; uploaded_at: string; url: string | null }

export function VoucherAttachments({ voucherId, challan, onClose }: {
  voucherId: string; challan: string; canEdit: boolean; onClose: () => void;
}) {
  const toast = useToast();
  const [atts, setAtts] = useState<Att[] | null>(null);

  async function load() {
    const res = await fetch(`/api/vouchers/${voucherId}/attachments`);
    const data = await res.json();
    if (!res.ok) { toast.error(data.error || "Couldn't load attachments"); setAtts([]); return; }
    setAtts(data.attachments ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const isImg = (t: string) => t.startsWith("image/");

  return (
    <Modal open onClose={onClose} title={`Attachments · ${challan}`} wide>
      <div>
        {atts === null ? (
          <div className="grid place-items-center py-10"><Spinner /></div>
        ) : atts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/10 p-8 text-center text-sm text-black/40">No attachments yet.</div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {atts.map((a) => (
              <div key={a.path} className="overflow-hidden rounded-xl border border-black/10 bg-black/[0.02]">
                <a href={a.url ?? "#"} target="_blank" rel="noreferrer" className="block">
                  {isImg(a.type) && a.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.url} alt={a.name} className="h-32 w-full object-cover" />
                  ) : (
                    <div className="flex h-32 w-full items-center justify-center text-forest-dark/60">
                      <FileText className="h-10 w-10" />
                    </div>
                  )}
                  <div className="truncate px-2 py-1.5 text-[11px] text-black/60" title={a.name}>{a.name}</div>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
