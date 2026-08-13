"use client";

import { Loader2, Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { addFilesToCollection, listMediaFiles } from "@/lib/cms-admin-client";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

interface CollectionAddMediaDialogProps {
  collectionId: number;
  existingIds: Set<number>;
  onClose: () => void;
  onAdded: () => void;
}

export function CollectionAddMediaDialog({
  collectionId,
  existingIds,
  onClose,
  onAdded,
}: CollectionAddMediaDialogProps) {
  const [files, setFiles] = useState<AdminMediaFile[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    listMediaFiles({ per_page: 100, search: search || undefined }).then(
      (result) => {
        setFiles(result.data.filter((f) => !existingIds.has(f.id)));
      },
    );
  }, [search, existingIds]);

  const handleAdd = async () => {
    if (selected.size === 0) return;
    setSubmitting(true);
    try {
      await addFilesToCollection(collectionId, Array.from(selected));
      onAdded();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelect = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Tambah File ke Koleksi</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Input
            placeholder="Cari file..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {files.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              Tidak ada file tersedia.
            </p>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
              {files.map((file) => (
                <Card
                  key={file.id}
                  className={`cursor-pointer transition-colors ${
                    selected.has(file.id)
                      ? "ring-2 ring-primary"
                      : "hover:bg-accent"
                  }`}
                  onClick={() => toggleSelect(file.id)}
                >
                  <CardContent className="p-2">
                    <div className="aspect-square rounded-md overflow-hidden bg-muted mb-1 flex items-center justify-center">
                      {file.is_image ? (
                        <img
                          src={file.url}
                          alt={file.original_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl">📎</span>
                      )}
                    </div>
                    <p className="text-xs truncate">{file.original_name}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between pt-4 border-t">
            <span className="text-sm text-muted-foreground">
              {selected.size} file dipilih
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose}>
                Batal
              </Button>
              <Button
                onClick={handleAdd}
                disabled={selected.size === 0 || submitting}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Tambah {selected.size > 0 ? `(${selected.size})` : ""}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
