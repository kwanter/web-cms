"use client";

import { useRouter } from "next/navigation";

import { useState, useCallback } from "react";

import { uploadMediaFile } from "@/lib/cms-admin-client";

export default function NewFilePage() {
  const router = useRouter();
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<Array<{ file: File; progress: number; error?: string }>>([]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = Array.from(e.dataTransfer.files);
    setFiles((prev) => [
      ...prev,
      ...droppedFiles.map((file) => ({ file, progress: 0 })),
    ]);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    setFiles((prev) => [
      ...prev,
      ...selectedFiles.map((file) => ({ file, progress: 0 })),
    ]);
  };

  const uploadFile = async (file: File, index: number) => {
    try {
      setFiles((prev) =>
        prev.map((item, i) =>
          i === index ? { ...item, progress: 10 } : item
        )
      );

      await uploadMediaFile(file);

      setFiles((prev) =>
        prev.map((item, i) =>
          i === index ? { ...item, progress: 100 } : item
        )
      );

      setTimeout(() => {
        setFiles((prev) => prev.filter((_, i) => i !== index));
      }, 500);
    } catch (error) {
      setFiles((prev) =>
        prev.map((item, i) =>
          i === index
            ? { ...item, error: "Gagal mengunggah" }
            : item
        )
      );
    }
  };

  const uploadAll = async () => {
    setUploading(true);
    for (let i = 0; i < files.length; i++) {
      if (!files[i].error) {
        await uploadFile(files[i].file, i);
      }
    }
    setUploading(false);
  };

  return (
    <div className="upload-page">
      <div className="file-header">
        <div className="file-header__top">
          <h1 className="file-header__title">Unggah Berkas</h1>
          <button
            onClick={() => router.push("/cms/dashboard/files")}
            className="btn btn--secondary"
          >
            Kembali
          </button>
        </div>
      </div>

      <div
        className={`upload-zone ${isDragging ? "upload-zone--dragging" : ""}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <input
          type="file"
          id="file-input"
          multiple
          onChange={handleFileInput}
          className="upload-zone__input"
        />
        <label htmlFor="file-input" className="upload-zone__label">
          <span className="upload-zone__icon">📁</span>
          <p className="upload-zone__text">
            Seret berkas ke sini atau klik untuk memilih
          </p>
          <span className="upload-zone__hint">
            Maksimal 50MB per berkas
          </span>
        </label>
      </div>

      {files.length > 0 && (
        <div className="upload-list">
          <div className="upload-list__header">
            <h3>{files.length} Berkas</h3>
            <button
              onClick={uploadAll}
              disabled={uploading}
              className="btn btn--primary"
            >
              {uploading ? "Mengunggah..." : "Unggah Semua"}
            </button>
          </div>

          <ul className="upload-list__items">
            {files.map((item, index) => (
              <li key={index} className="upload-item">
                <span className="upload-item__icon">
                  {item.file.type.startsWith("image/")
                    ? "🖼️"
                    : item.file.type.startsWith("video/")
                    ? "🎬"
                    : "📎"}
                </span>
                <span className="upload-item__name">{item.file.name}</span>
                <span className="upload-item__size">
                  {(item.file.size / 1024 / 1024).toFixed(2)} MB
                </span>
                {item.progress > 0 && !item.error && (
                  <div className="upload-item__progress">
                    <div
                      className="upload-item__progress-bar"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
                {item.error && (
                  <span className="upload-item__error">{item.error}</span>
                )}
                {item.progress === 100 && (
                  <span className="upload-item__success">✓ Selesai</span>
                )}
                <button
                  onClick={() =>
                    setFiles((prev) => prev.filter((_, i) => i !== index))
                  }
                  className="upload-item__remove"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
