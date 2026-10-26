"use client";

import { Search, FileText, Image as ImageIcon, Video, File, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { adminList } from "@/lib/cms-admin-client";

import type { AdminMediaFile, AdminPaginatedResponse } from "@/lib/cms-admin-types";

interface MediaLibraryBrowserProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (file: AdminMediaFile) => void;
  filterType?: "image" | "video" | "document" | "all";
  title?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileTypeIcon({
  mimeType,
  className,
}: {
  mimeType: string;
  className?: string;
}) {
  if (mimeType.startsWith("image/"))
    return <ImageIcon className={className ?? "h-4 w-4 text-blue-500"} />;
  if (mimeType.startsWith("video/"))
    return <Video className={className ?? "h-4 w-4 text-purple-500"} />;
  if (mimeType.includes("pdf"))
    return <FileText className={className ?? "h-4 w-4 text-red-500"} />;
  return <File className={className ?? "h-4 w-4 text-muted-foreground"} />;
}

export function MediaLibraryBrowser({
  open,
  filterType = "all",
  ...props
}: MediaLibraryBrowserProps) {
  // The Dialog stays mounted while closing so Radix can play its exit
  // animation; the session only remounts on the next open (episode bump) or
  // when the filter type changes, which resets state and drops stale reads.
  const [episodeState, setEpisodeState] = useState({ open, episode: 0 });
  let current = episodeState;
  if (episodeState.open !== open) {
    current = { open, episode: open ? episodeState.episode + 1 : episodeState.episode };
    setEpisodeState(current);
  }
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <MediaLibrarySession
        key={`${current.episode}-${filterType}`}
        open={open}
        filterType={filterType}
        {...props}
      />
    </Dialog>
  );
}

function MediaLibrarySession({
  open,
  onOpenChange,
  onSelect,
  filterType = "all",
  title = "Pilih Berkas",
}: MediaLibraryBrowserProps) {
  const [files, setFiles] = useState<AdminMediaFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [searchRevision, setSearchRevision] = useState(0);
  const requestSeq = useRef(0);

  const isImageMode = filterType === "image";
  const isListMode = filterType === "video" || filterType === "document";

  const resolveApiType = (): string => {
    if (filterType === "image") return "image";
    if (filterType === "video") return "video";
    return "file";
  };

  const fetchFiles = useCallback((pageNum: number, searchVal?: string) => {
    const seq = ++requestSeq.current;
    adminList<AdminPaginatedResponse<AdminMediaFile>>("admin/media-files", {
      type: resolveApiType(),
      per_page: 24,
      page: pageNum,
      ...(searchVal ? { search: searchVal } : {}),
    })
      .then((res) => {
        if (seq !== requestSeq.current) return;
        setFiles(res.data);
        setLastPage(res.meta.last_page);
        setPage(pageNum);
      })
      .catch(() => {
        if (seq === requestSeq.current) setError("Gagal memuat daftar berkas.");
      })
      .finally(() => {
        if (seq === requestSeq.current) setLoading(false);
      });
    // resolveApiType closes over filterType only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterType]);

  useEffect(() => {
    if (!open) return;
    fetchFiles(1);
    return () => { requestSeq.current += 1; };
  }, [open, fetchFiles]);

  // Closing invalidates in-flight reads while the exit animation plays.
  useEffect(() => {
    if (!open) requestSeq.current += 1;
  }, [open]);

  // Debounced search
  useEffect(() => {
    if (searchRevision === 0 || !open) return;
    const timer = setTimeout(() => {
      fetchFiles(1, search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, searchRevision, fetchFiles, open]);

  function requestPage(pageNum: number) {
    setLoading(true);
    setError("");
    fetchFiles(pageNum, search);
  }

  function handleSearch(value: string) {
    requestSeq.current += 1;
    setSearch(value);
    setSearchRevision((revision) => revision + 1);
    setLoading(true);
    setError("");
  }

  const handleSelect = (file: AdminMediaFile) => {
    onSelect(file);
    onOpenChange(false);
  };

  const filtered = files;

  return (
    <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {/* Search bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Cari berkas..."
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>

        {/* Content area */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {loading && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Memuat...
            </div>
          )}
          {error && (
            <p className="py-6 text-sm text-destructive text-center">{error}</p>
          )}
          {!loading && !error && filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {search ? "Tidak ada berkas yang cocok." : "Belum ada berkas."}
            </div>
          )}

          {/* Grid layout for images */}
          {!loading && !error && filtered.length > 0 && isImageMode && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 py-2">
              {filtered.map((f) => (
                <button
                  key={f.id}
                  onClick={() => handleSelect(f)}
                  className="relative aspect-square rounded-md overflow-hidden border focus:outline-none focus:ring-2 focus:ring-primary group"
                  title={f.original_name}
                >
                  {f.mime_type?.startsWith("image/") ? (
                     
                    <img
                      src={f.url}
                      alt={f.original_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-muted">
                      <FileTypeIcon
                        mimeType={f.mime_type ?? ""}
                        className="h-6 w-6"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-end justify-center pb-1">
                    <span className="text-white opacity-0 group-hover:opacity-100 transition-opacity text-xs text-center px-1 truncate w-full">
                      {f.original_name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* List layout for videos and documents */}
          {!loading && !error && filtered.length > 0 && isListMode && (
            <ul className="space-y-1 py-2">
              {filtered.map((f) => (
                <li key={f.id}>
                  <button
                    onClick={() => handleSelect(f)}
                    className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors text-left border border-transparent hover:border-border"
                  >
                    <FileTypeIcon
                      mimeType={f.mime_type ?? ""}
                      className="h-5 w-5 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {f.original_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(f.size)} &middot; {f.mime_type ?? ""}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* Default: grid for all/mixed */}
          {!loading && !error && filtered.length > 0 && filterType === "all" && (
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 py-2">
              {filtered.map((f) => (
                <button
                  key={f.id}
                  onClick={() => handleSelect(f)}
                  className="relative aspect-square rounded-md overflow-hidden border focus:outline-none focus:ring-2 focus:ring-primary group"
                  title={f.original_name}
                >
                  {f.mime_type?.startsWith("image/") ? (
                     
                    <img
                      src={f.url}
                      alt={f.original_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-muted gap-1 p-2">
                      <FileTypeIcon
                        mimeType={f.mime_type ?? ""}
                        className="h-5 w-5"
                      />
                      <span className="text-xs text-center truncate w-full px-1">
                        {f.original_name}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-end justify-center pb-1">
                    <span className="text-white opacity-0 group-hover:opacity-100 transition-opacity text-xs text-center px-1 truncate w-full">
                      {f.original_name}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Pagination */}
        {!loading && lastPage > 1 && (
          <div className="flex items-center justify-between pt-4 border-t">
            <p className="text-sm text-muted-foreground">
              Halaman {page} dari {lastPage}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => requestPage(page - 1)}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => requestPage(page + 1)}
                disabled={page >= lastPage}
              >
                Selanjutnya
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end pt-4 border-t">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </div>
      </DialogContent>
  );
}
