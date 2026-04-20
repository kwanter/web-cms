'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Star, StarOff, Download, Trash2, RefreshCw } from 'lucide-react';
import {
  bulkToggleFileFavorite,
  bulkTrashMediaFiles,
  bulkRestoreMediaFiles,
  bulkDownloadMediaFiles,
} from '@/lib/cms-admin-client';

interface BulkActionsBarProps {
  selectedCount: number;
  selectedFiles: Array<{ id: number }>;
  onClearSelection: () => void;
  onActionComplete: () => void;
  view: 'files' | 'trash';
}

export function BulkActionsBar({
  selectedCount,
  selectedFiles,
  onClearSelection,
  onActionComplete,
  view,
}: BulkActionsBarProps) {
  const [isLoading, setIsLoading] = useState(false);
  const fileIds = selectedFiles.map((f) => f.id);

  const handleBulkFavorite = async (isFavorite: boolean) => {
    setIsLoading(true);
    try {
      await bulkToggleFileFavorite(fileIds, isFavorite);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkTrash = async () => {
    const confirmed = confirm(`Move ${selectedCount} files to trash?`);
    if (!confirmed) return;

    setIsLoading(true);
    try {
      await bulkTrashMediaFiles(fileIds);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkRestore = async () => {
    setIsLoading(true);
    try {
      await bulkRestoreMediaFiles(fileIds);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleBulkDownload = async () => {
    setIsLoading(true);
    try {
      await bulkDownloadMediaFiles(fileIds);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-4 p-4 bg-muted/50 rounded-lg border">
      <Badge variant="secondary" className="text-sm">
        {selectedCount} selected
      </Badge>

      <div className="flex items-center gap-2 flex-1">
        {view === 'files' && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkFavorite(true)}
              disabled={isLoading}
            >
              <Star className="h-4 w-4 mr-2" />
              Favorite
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleBulkFavorite(false)}
              disabled={isLoading}
            >
              <StarOff className="h-4 w-4 mr-2" />
              Unfavorite
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={handleBulkTrash}
              disabled={isLoading}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Trash
            </Button>
          </>
        )}

        {view === 'trash' && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleBulkRestore}
            disabled={isLoading}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Restore
          </Button>
        )}

        <Button
          size="sm"
          variant="outline"
          onClick={handleBulkDownload}
          disabled={isLoading}
        >
          <Download className="h-4 w-4 mr-2" />
          Download
        </Button>
      </div>

      <Button size="sm" variant="ghost" onClick={onClearSelection}>
        Clear
      </Button>

      {isLoading && (
        <div className="text-sm text-muted-foreground">Processing...</div>
      )}
    </div>
  );
}
