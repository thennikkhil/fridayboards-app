"use client";

import { FileUp } from "lucide-react";
import { useState } from "react";
import { CanvasUploadDialog } from "../canvas-upload-dialog";
import { uploadPdf, type UploadedPdf } from "./upload-pdf";

export function PdfEmptyState({ boardId, onUploaded }: {
  boardId: string;
  onUploaded: (pdf: UploadedPdf) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <FileUp className="size-8 text-muted-foreground" aria-hidden="true" />
      <button
        type="button"
        className="ink-btn small"
        onClick={() => setOpen(true)}
      >
        Upload PDF
      </button>
      {open && <CanvasUploadDialog
        kind="pdf"
        onClose={() => setOpen(false)}
        onUpload={async (file) => onUploaded(await uploadPdf(boardId, file))}
      />}
    </div>
  );
}
