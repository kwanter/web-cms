'use client';

import { FileImage, FileVideo, FileText, File } from 'lucide-react';

import { Badge } from '@/components/ui/badge';

import type { AdminMediaFile } from '@/lib/cms-admin-types';

interface FileTypeBadgeProps {
  file: AdminMediaFile;
}

export function FileTypeBadge({ file }: FileTypeBadgeProps) {
  const getIconAndLabel = () => {
    if (file.is_image) {
      return { icon: FileImage, label: 'Gambar', variant: 'default' as const };
    }
    if (file.is_video) {
      return { icon: FileVideo, label: 'Video', variant: 'secondary' as const };
    }
    if (file.mime_type === 'application/pdf') {
      return { icon: FileText, label: 'PDF', variant: 'outline' as const };
    }
    return { icon: File, label: 'Dokumen', variant: 'outline' as const };
  };

  const { icon: Icon, label, variant } = getIconAndLabel();

  return (
    <Badge variant={variant} className="gap-1">
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  );
}