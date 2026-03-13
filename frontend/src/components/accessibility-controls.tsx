"use client";

import { useEffect, useState } from "react";

type AccessibilityControlsProps = {
  defaults?: Record<string, string>;
};

function getInitialValue(key: string, fallback: string) {
  if (typeof window === "undefined") {
    return fallback;
  }

  return window.localStorage.getItem(key) ?? fallback;
}

export function AccessibilityControls({ defaults }: AccessibilityControlsProps) {
  const [fontScale, setFontScale] = useState(() =>
    getInitialValue("pn-font-scale", defaults?.fontScale ?? "1"),
  );
  const [contrast, setContrast] = useState(() =>
    getInitialValue("pn-contrast", defaults?.contrast ?? "normal"),
  );

  useEffect(() => {
    document.documentElement.style.setProperty("--user-font-scale", fontScale);
    document.body.dataset.contrast = contrast;
    window.localStorage.setItem("pn-font-scale", fontScale);
    window.localStorage.setItem("pn-contrast", contrast);
  }, [contrast, fontScale]);

  return (
    <div className="accessibility-controls" aria-label="Aksesibilitas">
      <label>
        Teks
        <select value={fontScale} onChange={(event) => setFontScale(event.target.value)}>
          <option value="0.95">Kecil</option>
          <option value="1">Normal</option>
          <option value="1.1">Besar</option>
          <option value="1.2">Sangat besar</option>
        </select>
      </label>
      <label>
        Kontras
        <select value={contrast} onChange={(event) => setContrast(event.target.value)}>
          <option value="normal">Normal</option>
          <option value="high">Tinggi</option>
        </select>
      </label>
    </div>
  );
}
