"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { HIGHLIGHT_COLORS } from "./config";

export interface HighlightDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected: string;
  onSelect: (color: string) => void;
  onApply: () => void;
}

export function HighlightDialog({
  open,
  onOpenChange,
  selected,
  onSelect,
  onApply,
}: HighlightDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pilih Warna Sorotan</DialogTitle>
        </DialogHeader>
        <div className="py-4">
          <div className="grid grid-cols-5 gap-2">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onSelect(c)}
                className={cn(
                  "w-8 h-8 rounded border-2 transition-colors",
                  selected === c ? "border-foreground" : "border-border hover:border-foreground"
                )}
                style={{ backgroundColor: c }}
                title={c}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Input
              type="color"
              value={selected}
              onChange={(e) => onSelect(e.target.value)}
              className="w-12 h-8 p-0 cursor-pointer"
            />
            <span className="text-sm font-mono">{selected}</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
          <Button onClick={onApply}>Terapkan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
