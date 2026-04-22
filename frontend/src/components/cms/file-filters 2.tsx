"use client";

import { useState } from "react";

interface FileFiltersProps {
  currentType?: string;
  currentSearch?: string;
  onTypeChange: (type: string) => void;
  onSearch: (search: string) => void;
  selectedCount: number;
  onDeleteClick: () => void;
}

export function FileFilters({
  currentType,
  currentSearch,
  onTypeChange,
  onSearch,
  selectedCount,
  onDeleteClick,
}: FileFiltersProps) {
  const [searchInput, setSearchInput] = useState(currentSearch || "");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchInput);
  };

  return (
    <div className="file-filters">
      <form onSubmit={handleSearchSubmit} className="file-filters__search">
        <input
          type="text"
          placeholder="Cari berkas..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="input"
        />
        <button type="submit" className="btn btn--secondary">
          Cari
        </button>
      </form>

      <div className="file-filters__types">
        <button
          className={!currentType ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => onTypeChange("all")}
        >
          Semua
        </button>
        <button
          className={currentType === "image" ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => onTypeChange("image")}
        >
          Gambar
        </button>
        <button
          className={currentType === "video" ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => onTypeChange("video")}
        >
          Video
        </button>
        <button
          className={currentType === "pdf" ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => onTypeChange("pdf")}
        >
          PDF
        </button>
        <button
          className={currentType === "document" ? "btn btn--primary" : "btn btn--secondary"}
          onClick={() => onTypeChange("document")}
        >
          Dokumen
        </button>
      </div>

      {selectedCount > 0 && (
        <div className="file-filters__actions">
          <span className="file-filters__selected">
            {selectedCount} dipilih
          </span>
          <button onClick={onDeleteClick} className="btn btn--danger">
            Hapus
          </button>
        </div>
      )}
    </div>
  );
}
