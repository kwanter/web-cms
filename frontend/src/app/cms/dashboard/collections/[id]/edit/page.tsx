"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAdminResource } from "@/hooks/use-admin-resource";
import {
  getCollection,
  updateCollection,
} from "@/lib/cms-admin-client";

import type { AdminCollection } from "@/lib/cms-admin-types";

export default function CollectionEditPage() {
  const params = useParams();
  const router = useRouter();
  const collectionId = Number(params.id);

  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const { data: collection, loading } = useAdminResource<AdminCollection>(
    () => getCollection(collectionId),
    [collectionId],
  );

  // Sync loaded collection into the editable form state.
  const [formSource, setFormSource] = useState<AdminCollection | null>(null);
  if (collection && (formSource?.id !== collection.id || formSource?.name !== collection.name || formSource?.description !== collection.description)) {
    setFormSource(collection);
    setName(collection.name);
    setDescription(collection.description || "");
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateCollection(collectionId, {
        name,
        description: description || undefined,
      });
      router.push(`/cms/dashboard/collections/${collectionId}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/cms/dashboard/collections">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/cms/dashboard/collections">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <p className="text-muted-foreground">Koleksi tidak ditemukan.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href={`/cms/dashboard/collections/${collectionId}`}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-2xl font-bold">Edit Koleksi</h1>
      </div>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Detail Koleksi</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nama</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Deskripsi</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Deskripsi opsional..."
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Button type="submit" disabled={saving || !name.trim()}>
                {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Simpan
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  router.push(`/cms/dashboard/collections/${collectionId}`)
                }
              >
                Batal
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
