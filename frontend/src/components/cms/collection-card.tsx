'use client';

import { MoreVertical, FolderOpen, Trash2 } from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import type { AdminCollection } from '@/lib/cms-admin-types';

interface CollectionCardProps {
  collection: AdminCollection;
  canManage: boolean;
  onDelete?: () => void;
}

export function CollectionCard({ collection, canManage, onDelete }: CollectionCardProps) {
  return (
    <Card className="group hover:shadow-md transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <FolderOpen className="h-8 w-8 text-primary shrink-0" />
            <div className="min-w-0 flex-1">
              <CardTitle className="truncate">{collection.name}</CardTitle>
              {collection.description && (
                <CardDescription className="line-clamp-2 mt-1">
                  {collection.description}
                </CardDescription>
              )}
            </div>
          </div>
          {canManage && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="shrink-0" aria-label="Aksi koleksi">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/cms/dashboard/collections/${collection.id}`}>
                    Lihat Detail
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/cms/dashboard/collections/${collection.id}/edit`}>
                    Edit
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={onDelete}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Hapus
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1">
            <FolderOpen className="h-4 w-4" />
            <span>{collection.media_count || 0} file</span>
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <Button variant="outline" className="w-full" asChild>
          <Link href={`/cms/dashboard/collections/${collection.id}`}>
            Buka Koleksi
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
