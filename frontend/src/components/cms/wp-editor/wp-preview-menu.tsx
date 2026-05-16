"use client";

import { Eye } from "lucide-react";

import { Button } from "@/components/ui/button";

export function WpPreviewMenu({ disabled, onPreview }: { disabled?: boolean; onPreview: () => void }) {
  return (
    <Button disabled={disabled} size="sm" type="button" variant="outline" onClick={onPreview}>
      <Eye className="mr-2 size-4" />Preview
    </Button>
  );
}
