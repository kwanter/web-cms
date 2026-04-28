"use client";

import { Search, Image, Video, FileText, File, Trash2 } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface FileFiltersProps {
  currentType?: string;
  currentSearch?: string;
  onTypeChange: (type: string) => void;
  onSearch: (search: string) => void;
  selectedCount: number;
  onDeleteClick: () => void;
}

const TYPE_FILTERS = [
  { key: "all", label: "Semua", icon: File },
  { key: "image", label: "Gambar", icon: Image },
  { key: "video", label: "Video", icon: Video },
  { key: "pdf", label: "PDF", icon: FileText },
  { key: "document", label: "Dokumen", icon: File },
] as const;

export function FileFilters({
  currentType,
  currentSearch,
  onTypeChange,
  onSearch,
  selectedCount,
  onDeleteClick,
}: FileFiltersProps) {
  const [searchInput, setSearchInput] = useState(currentSearch || "");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchInput);
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Cari berkas..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9 w-[200px] lg:w-[280px]"
          />
        </form>

        <div className="flex gap-1">
          {TYPE_FILTERS.map(({ key, label, icon: Icon }) => (
            <Button
              key={key}
              variant={
                (key === "all" && !currentType) || currentType === key
                  ? "default"
                  : "outline"
              }
              size="sm"
              onClick={() => onTypeChange(key)}
              className="hidden sm:inline-flex gap-1.5"
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </Button>
          ))}
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-sm">
            {selectedCount} dipilih
          </Badge>
          <Button variant="destructive" size="sm" onClick={onDeleteClick}>
            <Trash2 className="h-4 w-4 mr-1" />
            Hapus
          </Button>
        </div>
      )}
    </div>
  );
}
