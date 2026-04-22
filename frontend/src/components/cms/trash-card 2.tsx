"use client";

import { useState } from "react";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { RefreshCw, File, FileVideo, FileText } from "lucide-react";
import { restoreMediaFile } from "@/lib/cms-admin-client";
import { useRouter } from "next/navigation";
import type { AdminMediaFile } from "@/lib/cms-admin-types";
import { toast } from "sonner";

interface TrashCardProps {
  file: AdminMediaFile;
  selected: boolean;
  onSelect: () => void;
}

export function TrashCard({ file, selected, onSelect }: TrashCardProps) {
  const router = useRouter();
  const [isRestoring, setIsRestoring] = useState(false);

  const daysUntilExpiry = file.trash_expires_at
    ? Math.floor((new Date(file.trash_expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  const isExpiringSoon = daysUntilExpiry !== null && daysUntilExpiry <= 7;

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      await restoreMediaFile(file.id);
      toast.success("Berkas dipulihkan");
      router.refresh();
    } catch (error) {
      toast.error("Gagal memulihkan berkas");
      setIsRestoring(false);
    }
  };

  return (
    <Card className={`trash-card ${selected ? 'ring-2 ring-primary' : ''}`}>
      <CardHeader className="relative p-4">
        <Checkbox
          checked={selected}
          onCheckedChange={onSelect}
          className="absolute top-2 left-2 z-10"
        />

        <div className="flex justify-center items-center h-40 bg-muted rounded">
          {file.is_image ? (
            <img
              src={file.url}
              alt={file.original_name}
              className="max-h-full max-w-full object-contain"
            />
          ) : file.is_video ? (
            <FileVideo className="h-12 w-12 text-muted-foreground" />
          ) : (
            <FileText className="h-12 w-12 text-muted-foreground" />
          )}
        </div>

        {isExpiringSoon && daysUntilExpiry && (
          <Badge variant="destructive" className="absolute top-2 right-2">
            {daysUntilExpiry} hari lagi
          </Badge>
        )}
      </CardHeader>

      <CardContent className="p-4">
        <p className="text-sm font-medium truncate">{file.original_name}</p>
        <p className="text-xs text-muted-foreground">
          {file.formatted_size} • {file.mime_type}
        </p>
        {file.trash_expires_at && (
          <p className={`text-xs mt-1 ${isExpiringSoon ? 'text-red-600' : ''}`}>
            Dihapus {new Date(file.trash_expires_at).toLocaleDateString('id-ID')}
          </p>
        )}
      </CardContent>

      <CardFooter className="p-4">
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={handleRestore}
          disabled={isRestoring}
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          {isRestoring ? 'Memulihkan...' : 'Pulihkan'}
        </Button>
      </CardFooter>
    </Card>
  );
}
