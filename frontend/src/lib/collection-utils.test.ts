import { describe, expect, it } from "vitest";

import { getMediaIcon } from "@/lib/collection-utils";

import type { AdminMediaFile } from "@/lib/cms-admin-types";

function file(mime_type: string): AdminMediaFile {
  return {
    id: 1,
    filename: "x",
    original_name: "x",
    mime_type,
    size: 0,
    disk: "public",
    path: "x",
    url: "x",
    is_favorite: false,
    uploaded_by: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
}

describe("getMediaIcon", () => {
  it("returns video icon for video mime types", () => {
    expect(getMediaIcon(file("video/mp4"))).toBe("🎬");
  });

  it("returns pdf icon for application/pdf", () => {
    expect(getMediaIcon(file("application/pdf"))).toBe("📄");
  });

  it("returns default clip icon for images", () => {
    expect(getMediaIcon(file("image/png"))).toBe("📎");
  });

  it("returns default clip icon for unknown mime types", () => {
    expect(getMediaIcon(file("application/octet-stream"))).toBe("📎");
  });
});
