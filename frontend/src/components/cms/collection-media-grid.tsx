"use client";

import { CollectionMediaGridItem } from "@/components/cms/collection-media-grid-item";
import { Button } from "@/components/ui/button";

import type {
  AdminMediaFile,
  AdminPaginatedResponse,
} from "@/lib/cms-admin-types";

interface CollectionMediaGridProps {
  mediaResult: AdminPaginatedResponse<AdminMediaFile>;
  currentPage: number;
  onPageChange: (page: number) => void;
  onRemove?: (mediaId: number) => void;
}

export function CollectionMediaGrid({
  mediaResult,
  currentPage,
  onPageChange,
  onRemove,
}: CollectionMediaGridProps) {
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {mediaResult.data.map((file) => (
          <CollectionMediaGridItem
            key={file.id}
            file={file}
            onRemove={onRemove}
          />
        ))}
      </div>

      {mediaResult.meta.last_page > 1 && (
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            disabled={currentPage === 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            ← Sebelumnya
          </Button>
          <span className="py-2 px-4 text-sm text-muted-foreground">
            Halaman {currentPage} dari {mediaResult.meta.last_page}
          </span>
          <Button
            variant="outline"
            disabled={currentPage >= mediaResult.meta.last_page}
            onClick={() => onPageChange(currentPage + 1)}
          >
            Selanjutnya →
          </Button>
        </div>
      )}
    </>
  );
}
