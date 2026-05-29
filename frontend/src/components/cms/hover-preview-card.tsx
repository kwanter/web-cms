'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Card, CardContent } from '@/components/ui/card';
import { formatBytes } from '@/lib/file-utils';

import type { AdminMediaFile } from '@/lib/cms-admin-types';

interface HoverPreviewCardProps {
  file: AdminMediaFile;
  triggerRect: DOMRect;
}

export function HoverPreviewCard({ file, triggerRect }: HoverPreviewCardProps) {
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const mountedRef = useRef(false);

  useLayoutEffect(() => {
    mountedRef.current = true;
  }, []);

  useEffect(() => {
    if (!mountedRef.current) return;

    const calculatePosition = () => {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let top = triggerRect.top;
      let left = triggerRect.right + 8;

      if (left + 320 > viewportWidth) {
        left = triggerRect.left - 328;
      }

      if (top + 240 > viewportHeight) {
        top = Math.max(0, viewportHeight - 248);
      }

      setPosition({ top, left });
    };

    calculatePosition();
  }, [triggerRect]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <Card
      className="fixed z-50 w-80 shadow-xl animate-in fade-in zoom-in-95 duration-200"
      style={{ top: position.top, left: position.left }}
    >
      <CardContent className="p-4">
        <div className="flex gap-4">
          <div className="flex-shrink-0 w-24 h-24 bg-muted rounded flex items-center justify-center">
            {file.is_image ? (
              <img
                src={file.url}
                alt={file.original_name}
                className="max-w-full max-h-full object-contain"
              />
            ) : (
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Preview</p>
                <p className="text-xs text-muted-foreground">not available</p>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{file.original_name}</p>
            <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
            {file.mime_type && (
              <p className="text-xs text-muted-foreground truncate">{file.mime_type}</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>,
    document.body
  );
}