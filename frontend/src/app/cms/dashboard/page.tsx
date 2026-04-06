"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { adminList } from "@/lib/cms-admin-client";

import type { DashboardStats } from "@/lib/cms-admin-types";

type StatCard = {
  title: string;
  value: number;
  href: string;
  description: string;
  color: string;
};

function StatCardSkeleton() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <Skeleton className="h-4 w-24" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-8 w-16 mb-1" />
        <Skeleton className="h-3 w-32" />
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "published"
      ? "default"
      : status === "draft"
        ? "secondary"
        : "outline";
  return <Badge variant={variant}>{status}</Badge>;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminList<DashboardStats>("admin/dashboard/stats")
      .then(setStats)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const statCards: StatCard[] = stats
    ? [
        {
          title: "Berita",
          value: stats.posts_count,
          href: "/cms/dashboard/posts",
          description: `${stats.posts_published} terbit, ${stats.posts_draft} draf`,
          color: "text-primary",
        },
        {
          title: "Halaman",
          value: stats.pages_count,
          href: "/cms/dashboard/pages",
          description: "Total halaman statis",
          color: "text-blue-700",
        },
        {
          title: "Galeri",
          value: stats.gallery_count,
          href: "/cms/dashboard/gallery",
          description: "Foto & video",
          color: "text-emerald-700",
        },
        {
          title: "Aplikasi",
          value: stats.applications_count,
          href: "/cms/dashboard/applications",
          description: "Link aplikasi layanan",
          color: "text-amber-700",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Ringkasan konten dan aktivitas terbaru.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? (
          <>
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </>
        ) : (
          statCards.map((card) => (
            <Link key={card.title} href={card.href}>
              <Card className="hover:shadow-md transition-shadow cursor-pointer">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {card.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className={`text-3xl font-bold ${card.color}`}>
                    {card.value}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {card.description}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))
        )}
      </div>

      {/* Error state */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <p className="text-destructive text-sm">
              Gagal memuat statistik: {error}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Recent posts */}
      {stats && stats.recent_posts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Berita Terbaru</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.recent_posts.map((post) => (
                <Link
                  key={post.id}
                  href={`/cms/dashboard/posts/${post.id}/edit`}
                  className="flex items-center justify-between gap-4 rounded-lg p-2 hover:bg-muted/50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{post.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {post.published_at
                        ? new Date(post.published_at).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : "Belum dipublikasi"}
                    </p>
                  </div>
                  <StatusBadge status={post.status} />
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick actions */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="/cms/dashboard/posts/new">
          <Card className="hover:shadow-md transition-shadow cursor-pointer group">
            <CardContent className="pt-6 text-center">
              <p className="font-medium group-hover:text-primary transition-colors">
                + Tulis Berita Baru
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/cms/dashboard/pages/new">
          <Card className="hover:shadow-md transition-shadow cursor-pointer group">
            <CardContent className="pt-6 text-center">
              <p className="font-medium group-hover:text-primary transition-colors">
                + Buat Halaman Baru
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/cms/dashboard/gallery/new">
          <Card className="hover:shadow-md transition-shadow cursor-pointer group">
            <CardContent className="pt-6 text-center">
              <p className="font-medium group-hover:text-primary transition-colors">
                + Unggah ke Galeri
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
