"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { ComponentType, ReactNode } from "react";

interface AdminListShellProps {
  title: string;
  countLabel: string;
  createHref?: string;
  createLabel?: string;
  createIcon?: ComponentType<{ className?: string }>;
  /** Optional stats strip under the header (e.g. status-count badges). */
  stats?: ReactNode;
  /** Filter/search bar. */
  filters?: ReactNode;
  error?: string | null;
  loading: boolean;
  isEmpty: boolean;
  emptyTitle: string;
  emptyHint: string;
  emptyIcon?: ComponentType<{ className?: string }>;
  /** Column count for the skeleton and empty rows. */
  columns: number;
  /** <TableRow> of <TableHead> cells; the shell owns Table/TableHeader. */
  tableHead: ReactNode;
  /** Mapped desktop rows — rendered when not loading and not showing the empty state. */
  rows: ReactNode;
  /** Mapped mobile cards — rendered when not loading and not showing the empty state. */
  cards: ReactNode;
  /** Configured <Pagination />. */
  pagination?: ReactNode;
  /** Mount point for dialogs (e.g. <ResourceDeleteDialog />). */
  overlay?: ReactNode;
}

function EmptyState({
  icon: Icon,
  title,
  hint,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  hint: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-muted-foreground">
      {Icon && <Icon className="h-10 w-10 opacity-30" />}
      <div className="text-center">
        <p className="font-medium">{title}</p>
        <p className="text-sm">{hint}</p>
      </div>
    </div>
  );
}

export function AdminListShell({
  title,
  countLabel,
  createHref,
  createLabel,
  createIcon: CreateIcon,
  stats,
  filters,
  error,
  loading,
  isEmpty,
  emptyTitle,
  emptyHint,
  emptyIcon,
  columns,
  tableHead,
  rows,
  cards,
  pagination,
  overlay,
}: AdminListShellProps) {
  // A failed initial fetch surfaces the error banner; suppress the empty state
  // so users never see "Gagal memuat" next to "Tidak ada … ditemukan".
  const showEmptyState = isEmpty && !error;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{countLabel}</p>
        </div>
        {createHref && createLabel && (
          <Button asChild>
            <Link href={createHref}>
              {CreateIcon && <CreateIcon className="mr-2 h-4 w-4" />}
              {createLabel}
            </Link>
          </Button>
        )}
      </div>

      {stats}
      {filters}

      {error && (
        <div className="p-4 bg-destructive/10 text-destructive rounded-lg">{error}</div>
      )}

      <div className="hidden md:block border rounded-lg">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>{tableHead}</TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={columns}>
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : showEmptyState ? (
                <TableRow>
                  <TableCell colSpan={columns}>
                    <div className="py-8">
                      <EmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint} />
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                rows
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="md:hidden space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-4 w-3/4 mb-2" />
              <Skeleton className="h-3 w-1/2 mb-3" />
            </Card>
          ))
        ) : showEmptyState ? (
          <Card className="p-8">
            <EmptyState icon={emptyIcon} title={emptyTitle} hint={emptyHint} />
          </Card>
        ) : (
          cards
        )}
      </div>

      {pagination}
      {overlay}
    </div>
  );
}
