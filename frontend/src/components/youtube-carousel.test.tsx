import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { YoutubeCarousel } from "./youtube-carousel";

describe("YoutubeCarousel", () => {
  it("sends the site origin to the embedded YouTube player", () => {
    render(
      <YoutubeCarousel
        items={[{
          title: "Court video",
          image: "/video.jpg",
          href: "https://www.youtube.com/watch?v=example",
          embedUrl: "https://www.youtube.com/embed/example",
        }]}
      />,
    );

    expect(screen.getByTitle("Court video")).toHaveAttribute(
      "referrerpolicy",
      "strict-origin-when-cross-origin",
    );
  });
});
