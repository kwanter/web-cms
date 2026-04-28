"use client";

import { FileText, Eye } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface PdfEmbedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileUrl: string;
  fileName: string;
  /** User chose "insert as link" */
  onInsertAsLink: () => void;
  /** User chose "embed PDF viewer" */
  onInsertAsEmbed: () => void;
}

export function PdfEmbedDialog({
  open,
  onOpenChange,
  fileName,
  onInsertAsLink,
  onInsertAsEmbed,
}: PdfEmbedDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sisipkan PDF</DialogTitle>
        </DialogHeader>
        <div className="py-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            <strong>{fileName}</strong> — pilih cara menyisipkan:
          </p>
          <div className="space-y-2">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => {
                onInsertAsLink();
                onOpenChange(false);
              }}
            >
              <FileText className="w-4 h-4 mr-2" />
              Sisipkan sebagai tautan unduhan
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => {
                onInsertAsEmbed();
                onOpenChange(false);
              }}
            >
              <Eye className="w-4 h-4 mr-2" />
              Sisipkan tampilan PDF (viewer)
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
