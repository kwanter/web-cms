"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listCollections } from "@/lib/cms-admin-client";

import type { AdminCollection } from "@/lib/cms-admin-types";

interface CollectionSelectorProps {
  value: number | null;
  onChange: (value: number | null) => void;
  onCreateNew?: () => void;
  disabled?: boolean;
}

export function CollectionSelector({
  value,
  onChange,
  onCreateNew,
  disabled = false
}: CollectionSelectorProps) {
  const [collections, setCollections] = useState<AdminCollection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadCollections = async () => {
      try {
        const result = await listCollections({ per_page: 100 });
        setCollections(result.data);
      } catch (error) {
        console.error("Failed to load collections:", error);
      } finally {
        setLoading(false);
      }
    };

    loadCollections();
  }, []);

  return (
    <div className="flex gap-2">
      <Select
        value={value?.toString() || ""}
        onValueChange={(val) => onChange(val ? parseInt(val) : null)}
        disabled={disabled || loading}
      >
        <SelectTrigger className="flex-1">
          <SelectValue placeholder="Pilih Koleksi" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="null">Tanpa Koleksi</SelectItem>
          {collections.map((collection) => (
            <SelectItem key={collection.id} value={collection.id.toString()}>
              {collection.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {onCreateNew && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onCreateNew}
          disabled={disabled}
          title="Buat Koleksi Baru"
        >
          <Plus className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
