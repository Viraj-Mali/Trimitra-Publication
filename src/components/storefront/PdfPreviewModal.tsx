"use client";

import { ExternalLink } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { isSafeHttpOrRelativeUrl } from "@/lib/security/sanitize";

interface PdfPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  pdfUrl: string;
}

export function PdfPreviewModal({
  open,
  onClose,
  title,
  pdfUrl,
}: PdfPreviewModalProps) {
  const safePdfUrl = isSafeHttpOrRelativeUrl(pdfUrl) ? pdfUrl.trim() : null;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Sample Preview — ${title}`}
      maxWidthClass="max-w-4xl"
    >
      {safePdfUrl ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-beige-100 px-3.5 py-2 text-xs text-navy-800">
            <span>Viewing sample chapters before purchasing the printed edition.</span>
            <a
              href={safePdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-navy-900 underline"
            >
              <span>Open PDF in new tab</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
          <div className="h-[65dvh] w-full overflow-hidden rounded-xl border border-beige-300 bg-beige-50">
            <iframe
              title={`Sample PDF preview for ${title}`}
              src={`${safePdfUrl}#toolbar=1&navpanes=0`}
              className="h-full w-full"
            />
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">
          Sample PDF preview URL is invalid or unavailable.
        </p>
      )}
    </ModalDialog>
  );
}
