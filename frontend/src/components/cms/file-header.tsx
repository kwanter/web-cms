import type { AdminMediaFileStats } from "@/lib/cms-admin-types";

interface FileHeaderProps {
  stats: AdminMediaFileStats | null;
}

export function FileHeader({ stats }: FileHeaderProps) {
  const formatBytes = (bytes: number | null | undefined): string => {
    if (bytes == null) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let size = bytes;
    let unit = 0;

    while (size >= 1024 && unit < 3) {
      size /= 1024;
      unit++;
    }

    return `${size.toFixed(1)} ${units[unit]}`;
  };

  return (
    <div className="file-header">
      <div className="file-header__top">
        <h1 className="file-header__title">Berkas</h1>
        <a
          href="/cms/dashboard/files/new"
          className="btn btn--primary"
          style={{ textDecoration: "none" }}
        >
          + Unggah Berkas
        </a>
      </div>

      {stats && (
        <div className="file-stats">
          <div className="file-stat">
            <span className="file-stat__label">Total</span>
            <span className="file-stat__value">{stats.total}</span>
          </div>
          <div className="file-stat">
            <span className="file-stat__label">Gambar</span>
            <span className="file-stat__value">{stats.images}</span>
          </div>
          <div className="file-stat">
            <span className="file-stat__label">Video</span>
            <span className="file-stat__value">{stats.videos}</span>
          </div>
          <div className="file-stat">
            <span className="file-stat__label">PDF</span>
            <span className="file-stat__value">{stats.pdfs}</span>
          </div>
          <div className="file-stat">
            <span className="file-stat__label">Dokumen</span>
            <span className="file-stat__value">{stats.documents}</span>
          </div>
          <div className="file-stat">
            <span className="file-stat__label">Ukuran</span>
            <span className="file-stat__value">{formatBytes(stats.total_size)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
