"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";

import { MAX_PDF_BYTES, PDF_CONTENT_TYPE } from "@/lib/pdf-constants";
import { uploadBoardFile } from "../upload-board-file";

export { MAX_PDF_BYTES };

export type UploadedPdf = { fileId: string; fileName: string };

export function isPdf(file: File) {
  return file.type === PDF_CONTENT_TYPE || file.name.toLowerCase().endsWith(".pdf");
}

export function usePdfUpload(boardId: string) {
  const [isUploading, setIsUploading] = useState(false);

  const upload = useCallback(
    async (file: File): Promise<UploadedPdf | null> => {
      if (!isPdf(file)) {
        toast.error("Only PDF files can be added to a board.");
        return null;
      }
      if (file.size > MAX_PDF_BYTES) {
        toast.error("That PDF is larger than 16 MB. Try a smaller file.");
        return null;
      }

      setIsUploading(true);
      const toastId = toast.loading(`Uploading ${file.name}…`);
      try {
        const uploaded = await uploadBoardFile(boardId, file, PDF_CONTENT_TYPE);
        toast.success(`${file.name} added`, { id: toastId });
        return uploaded;
      } catch (error) {
        console.error(error);
        const message =
          error instanceof TypeError
            ? "Couldn't reach file storage. Check your connection and the bucket's CORS rule."
            : error instanceof Error
              ? error.message
              : `Couldn't upload ${file.name}.`;
        toast.error(message, { id: toastId });
        return null;
      } finally {
        setIsUploading(false);
      }
    },
    [boardId],
  );

  return { upload, isUploading };
}
