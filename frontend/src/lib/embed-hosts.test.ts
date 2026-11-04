import { describe, expect, it } from "vitest";

import { toPrivacyEnhancedYoutubeEmbed } from "@/lib/embed-hosts";

describe("toPrivacyEnhancedYoutubeEmbed", () => {
  it("serves a YouTube embed from the privacy-enhanced host", () => {
    expect(toPrivacyEnhancedYoutubeEmbed("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(toPrivacyEnhancedYoutubeEmbed("https://youtube.com/embed/dQw4w9WgXcQ?start=30")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=30",
    );
  });

  it("leaves an already privacy-enhanced embed untouched", () => {
    const src = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";

    expect(toPrivacyEnhancedYoutubeEmbed(src)).toBe(src);
  });

  it("leaves watch links, foreign hosts and empty values alone", () => {
    for (const src of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://evil.example.com/embed/dQw4w9WgXcQ",
      "javascript:alert(1)",
      "about:blank",
    ]) {
      expect(toPrivacyEnhancedYoutubeEmbed(src), src).toBe(src);
    }

    expect(toPrivacyEnhancedYoutubeEmbed(undefined)).toBeUndefined();
  });
});
