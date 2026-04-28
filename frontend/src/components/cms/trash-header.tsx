"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { emptyTrash } from "@/lib/cms-admin-client";

import type { AdminMediaFileStats, TrashStats } from "@/lib/cms-admin-types";



interface TrashHeaderProps {
  stats: AdminMediaFileStats | null;
}

export function TrashHeader({ stats }: TrashHeaderProps) {
  const router = useRouter();
  const { hasRole } = useAuth();
  const canEmptyTrash = hasRole("admin_it");

  const handleEmptyTrash = async () => {
    const confirmed = confirm(
      "Yakin ingin mengosongkan sampah? Semua berkas akan dihapus permanen."
    );
    if (!confirmed) return;

    try {
      const result = await emptyTrash();
      toast.success(`${result.deleted} berkas dihapus permanen`);
      router.refresh();
    } catch (error) {
      toast.error("Gagal mengosongkan sampah");
    }
  };

  const trashStats = stats as TrashStats | null;

  return (
    <div className="trash-header space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sampah Berkas</h1>
          <p className="text-muted-foreground">
            Berkas yang dihapus akan dibersihkan secara otomatis setelah 30 hari
          </p>
        </div>
        <Link href="/cms/dashboard/files">
          <Button variant="outline">Kembali</Button>
        </Link>
      </div>

      {trashStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 border rounded-lg">
            <span className="text-sm text-muted-foreground">Dalam Sampah</span>
            <span className="text-2xl font-bold">{trashStats.trash_count}</span>
          </div>
          <div className="p-4 border rounded-lg">
            <span className="text-sm text-muted-foreground">Akan Dihapus</span>
            <span className="text-2xl font-bold text-orange-600">
              {trashStats.expiring_soon}
            </span>
            <span className="text-xs text-muted-foreground block">
              dalam 7 hari
            </span>
          </div>
        </div>
      )}

      {canEmptyTrash && trashStats && trashStats.trash_count > 0 && (
        <Button
          variant="destructive"
          onClick={handleEmptyTrash}
          disabled={trashStats.trash_count === 0}
        >
          Kosongkan Sampah
        </Button>
      )}
    </div>
  );
}
