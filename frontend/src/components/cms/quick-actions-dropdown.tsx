'use client';

import { MoreHorizontal, Star, StarOff, Edit, Trash2, Download, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  toggleFileFavorite,
  downloadMediaFile,
  moveFileToTrash,
} from '@/lib/cms-admin-client';

import { FileRenameModal } from './file-rename-modal';
import { FileReplaceModal } from './file-replace-modal';

import type { AdminMediaFile } from '@/lib/cms-admin-types';

interface QuickActionsDropdownProps {
  file: AdminMediaFile;
  view: 'files' | 'trash';
  onActionComplete: () => void;
  onUpdate?: () => void;
}

export function QuickActionsDropdown({
  file,
  view,
  onActionComplete,
  onUpdate,
}: QuickActionsDropdownProps) {
  const [showRename, setShowRename] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleToggleFavorite = async () => {
    setIsLoading(true);
    try {
      await toggleFileFavorite(file.id, file.is_favorite);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = async () => {
    setIsLoading(true);
    try {
      await downloadMediaFile(file.id, file.original_name);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrash = async () => {
    const confirmed = confirm(`Move "${file.original_name}" to trash?`);
    if (!confirmed) return;

    setIsLoading(true);
    try {
      await moveFileToTrash(file.id);
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestore = async () => {
    setIsLoading(true);
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000/api'}/v1/admin/media-files/${file.id}/restore`, {
        method: 'POST',
        credentials: 'include',
      });
      onActionComplete();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {view === 'files' && (
            <>
              <DropdownMenuItem onClick={() => setShowRename(true)}>
                <Edit className="h-4 w-4 mr-2" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShowReplace(true)}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Replace
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleToggleFavorite} disabled={isLoading}>
                {file.is_favorite ? (
                  <>
                    <StarOff className="h-4 w-4 mr-2" />
                    Remove from favorites
                  </>
                ) : (
                  <>
                    <Star className="h-4 w-4 mr-2" />
                    Add to favorites
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleDownload} disabled={isLoading}>
                <Download className="h-4 w-4 mr-2" />
                Download
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleTrash} disabled={isLoading}>
                <Trash2 className="h-4 w-4 mr-2" />
                Move to trash
              </DropdownMenuItem>
            </>
          )}

          {view === 'trash' && (
            <>
              <DropdownMenuItem onClick={handleRestore} disabled={isLoading}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Restore
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleDownload} disabled={isLoading}>
                <Download className="h-4 w-4 mr-2" />
                Download
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleTrash} disabled={isLoading}>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete permanently
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <FileRenameModal
        file={file}
        isOpen={showRename}
        onClose={() => setShowRename(false)}
        onUpdate={onUpdate || onActionComplete}
      />

      <FileReplaceModal
        file={file}
        isOpen={showReplace}
        onClose={() => setShowReplace(false)}
        onUpdate={onUpdate || onActionComplete}
      />
    </>
  );
}