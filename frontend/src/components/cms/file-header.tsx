import { Plus, Image as ImageIcon, Video, FileText, File, HardDrive } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import type { AdminMediaFileStats } from "@/lib/cms-admin-types";

interface FileHeaderProps {
  stats: AdminMediaFileStats | null;
}

export function FileHeader({ stats }: FileHeaderProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Berkas</h1>
          <p className="text-sm text-muted-foreground">
            Kelola berkas dan media Anda
          </p>
        </div>
        <Button asChild>
          <Link href="/cms/dashboard/files/new">
            <Plus className="h-4 w-4 mr-2" />
            Unggah Berkas
          </Link>
        </Button>
      </div>

      {stats && (
        <div className="flex flex-wrap gap-2">
          <Badge variant="default" className="gap-1.5 px-3 py-1 text-sm">
            <File className="h-3.5 w-3.5" />
            {stats.total} Total
          </Badge>
          <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-sm">
            <ImageIcon className="h-3.5 w-3.5" />
            {stats.images} Gambar
          </Badge>
          <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-sm">
            <Video className="h-3.5 w-3.5" />
            {stats.videos} Video
          </Badge>
          <Badge variant="outline" className="gap-1.5 px-3 py-1 text-sm">
            <FileText className="h-3.5 w-3.5" />
            {stats.pdfs} PDF
          </Badge>
          <Badge variant="outline" className="gap-1.5 px-3 py-1 text-sm">
            <File className="h-3.5 w-3.5" />
            {stats.documents} Dokumen
          </Badge>
          <Badge variant="outline" className="gap-1.5 px-3 py-1 text-sm">
            <HardDrive className="h-3.5 w-3.5" />
            {formatBytes(stats.total_size)}
          </Badge>
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < 3) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(1)} ${units[unit]}`;
}
