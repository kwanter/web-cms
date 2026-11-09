"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAsyncAction } from "@/hooks/use-async-action";
import { updateFileMetadata } from "@/lib/cms-admin-client";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

interface MetadataPanelProps {
  file: AdminMediaFile;
  onUpdate: () => void;
}

export function MetadataPanel({ file, onUpdate }: MetadataPanelProps) {
  const [altText, setAltText] = useState(file.alt_text || "");
  const [description, setDescription] = useState(file.description || "");
  // One save at a time: start() refuses a second run synchronously.
  const { state: save, start: startSave } = useAsyncAction();
  const isSaving = save.status === "pending";

  async function handleSave() {
    if (!startSave()) return;
    try {
      await updateFileMetadata(file.id, {
        alt_text: altText || undefined,
        description: description || undefined,
      });
      onUpdate();
    } catch (error) {
      console.error("Failed to update metadata:", error);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="alt-text">Alt Text</Label>
        <Input
          id="alt-text"
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="Deskripsi alternatif untuk gambar..."
          disabled={isSaving}
        />
        <p className="text-xs text-muted-foreground mt-1">
          Digunakan untuk SEO dan aksesibilitas
        </p>
      </div>

      <div>
        <Label htmlFor="description">Deskripsi</Label>
        <Textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deskripsi file media..."
          rows={3}
          disabled={isSaving}
        />
      </div>

      <Button onClick={handleSave} disabled={isSaving}>
        {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Simpan Metadata
      </Button>
    </div>
  );
}
