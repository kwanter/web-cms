'use client';

import { Loader2, FileText, Link as LinkIcon, FolderOpen, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getFileUsage } from '@/lib/cms-admin-client';
import { AdminMediaFile, FileUsage } from '@/lib/cms-admin-types';
import { formatBytes, formatDate } from '@/lib/file-utils';

interface FileDetailsPanelProps {
  file: AdminMediaFile;
  onClose?: () => void;
}

export function FileDetailsPanel({ file, onClose }: FileDetailsPanelProps) {
  const [usage, setUsage] = useState<FileUsage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getFileUsage(file.id)
      .then(setUsage)
      .finally(() => setLoading(false));
  }, [file.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="border-b p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold truncate">{file.original_name}</h3>
            <p className="text-sm text-muted-foreground">{file.filename}</p>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="ml-4 text-sm text-muted-foreground hover:text-foreground"
              aria-label="Tutup"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <Tabs defaultValue="details" className="w-full">
          <TabsList className="w-full justify-start border-b rounded-none h-auto p-0">
            <TabsTrigger value="details" className="border-b-2 border-transparent data-[state=active]:border-primary">
              Detail
            </TabsTrigger>
            <TabsTrigger value="usage" className="border-b-2 border-transparent data-[state=active]:border-primary">
              Penggunaan {usage && `(${usage.total_references})`}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="p-4 space-y-4">
            <DetailRow label="Tipe" value={file.mime_type} />
            <DetailRow label="Ukuran" value={formatBytes(file.size)} />
            <DetailRow label="Diunggah" value={formatDate(file.created_at)} />
            <DetailRow
              label="Pengunggah"
              value={file.uploader?.name || 'Tidak diketahui'}
            />
            {file.alt_text && (
              <DetailRow label="Alt Text" value={file.alt_text} />
            )}
            {file.description && (
              <DetailRow label="Deskripsi" value={file.description} />
            )}
            <DetailRow
              label="Disk"
              value={file.disk}
            />
            <DetailRow
              label="Path"
              value={file.path}
              className="text-xs font-mono"
            />
          </TabsContent>

          <TabsContent value="usage" className="p-4">
            {usage ? (
              <UsageContent usage={usage} />
            ) : (
              <p className="text-sm text-muted-foreground">Tidak ada data penggunaan</p>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  className
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-sm font-medium text-muted-foreground w-24 shrink-0">
        {label}
      </span>
      <span className={`text-sm flex-1 break-all ${className || ''}`}>{value}</span>
    </div>
  );
}

function UsageContent({ usage }: { usage: FileUsage }) {
  const hasUsage =
    usage.usage.posts.length > 0 ||
    usage.usage.pages.length > 0 ||
    usage.usage.collections.length > 0;

  if (!hasUsage) {
    return (
      <div className="text-center py-8">
        <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
        <p className="text-sm text-muted-foreground">
          Berkas ini tidak digunakan di mana pun
        </p>
        {usage.safe_to_delete && (
          <Badge variant="outline" className="mt-2">
            Aman dihapus
          </Badge>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {usage.usage.posts.length > 0 && (
        <UsageSection
          icon={<FileText className="h-4 w-4" />}
          title="Artikel"
          items={usage.usage.posts}
          hrefPattern="/cms/dashboard/posts/[id]/edit"
        />
      )}

      {usage.usage.pages.length > 0 && (
        <UsageSection
          icon={<FileText className="h-4 w-4" />}
          title="Halaman"
          items={usage.usage.pages}
          hrefPattern="/cms/dashboard/pages/[id]/edit"
        />
      )}

      {usage.usage.collections.length > 0 && (
        <UsageSection
          icon={<FolderOpen className="h-4 w-4" />}
          title="Koleksi"
          items={usage.usage.collections}
          hrefPattern="/cms/dashboard/collections/[id]"
        />
      )}

      {!usage.safe_to_delete && (
        <div className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-500 pt-2 border-t">
          <Clock className="h-4 w-4" />
          <span>Berkas ini sedang digunakan dan tidak boleh dihapus</span>
        </div>
      )}
    </div>
  );
}

function UsageSection({
  icon,
  title,
  items,
  hrefPattern,
}: {
  icon: React.ReactNode;
  title: string;
  items: Array<{ id: number; title?: string; name?: string }>;
  hrefPattern: string;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 text-sm font-medium mb-2">
        {icon}
        <span>{title}</span>
        <Badge variant="secondary">{items.length}</Badge>
      </div>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={hrefPattern.replace('[id]', item.id.toString())}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground group"
            >
              <LinkIcon className="h-3 w-3 shrink-0" />
              <span className="truncate group-hover:underline">{item.title || item.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
