"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { AdminMenu } from "@/lib/cms-admin-types";

interface SortableMenuItemProps {
  menu: AdminMenu;
  depth: number;
  onEdit: (menu: AdminMenu) => void;
  onDelete: (menu: AdminMenu) => void;
}

export function SortableMenuItem({ menu, depth, onEdit, onDelete }: SortableMenuItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: menu.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    paddingLeft: `${depth * 24 + 16}px`,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 px-4 py-3 hover:bg-muted/50 transition-colors",
        isDragging && "bg-muted z-50 shadow-lg rounded-md"
      )}
    >
      <button
        type="button"
        className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground shrink-0"
        {...attributes}
        {...listeners}
        title="Seret untuk mengurutkan"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {depth > 0 && (
        <div className="flex items-center gap-1 shrink-0">
          {Array.from({ length: depth }).map((_, i) => (
            <div key={i} className="w-6 h-px bg-border" />
          ))}
          <div className="w-px h-6 bg-border" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium truncate">{menu.label}</span>
          <Badge
            variant={menu.is_active ? "default" : "secondary"}
            className="text-xs shrink-0"
          >
            {menu.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
          {menu.target === "_blank" && (
            <Badge variant="outline" className="text-xs shrink-0">
              External
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground truncate">{menu.url}</p>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Button variant="ghost" size="sm" onClick={() => onEdit(menu)}>
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() => onDelete(menu)}
        >
          Hapus
        </Button>
      </div>
    </div>
  );
}
