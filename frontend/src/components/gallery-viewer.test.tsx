import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GalleryViewer } from "@/components/gallery-viewer";

describe("GalleryViewer", () => {
  afterEach(cleanup);

  it("opens an uploaded video in a controlled dialog and unmounts it on close", () => {
    render(
      <GalleryViewer
        items={[
          {
            title: "Court session",
            image: "/poster.jpg",
            mediaType: "video_upload",
            videoSrc: "https://api.example.test/storage/court.mp4",
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Putar video: Court session" }));

    const dialog = screen.getByRole("dialog");
    const video = dialog.querySelector("video");
    expect(video?.getAttribute("src")).toBe("https://api.example.test/storage/court.mp4");
    expect(video?.hasAttribute("controls")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    expect(document.querySelector("video")).toBeNull();
  });

  it("renders a playback error alert when the native video fails", () => {
    render(
      <GalleryViewer
        items={[
          {
            title: "Court session",
            image: "/poster.jpg",
            mediaType: "video_upload",
            videoSrc: "https://api.example.test/storage/court.mp4",
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Putar video: Court session" }));

    const video = screen.getByRole("dialog").querySelector("video");
    expect(video).not.toBeNull();
    fireEvent.error(video!);

    expect(screen.getByRole("alert")).toHaveTextContent("Video tidak dapat diputar.");
  });

  it("disables a video_upload item without videoSrc and never opens its dialog", () => {
    render(
      <GalleryViewer
        items={[
          {
            title: "Missing source",
            image: "/poster.jpg",
            mediaType: "video_upload",
          },
        ]}
      />,
    );

    const button = screen.getByRole("button", { name: "Putar video: Missing source" });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("disables an uploaded video with an unsafe source URL", () => {
    render(
      <GalleryViewer
        items={[
          {
            title: "Unsafe source",
            image: "/poster.jpg",
            mediaType: "video_upload",
            videoSrc: "javascript:alert(1)",
          },
        ]}
      />,
    );

    const button = screen.getByRole("button", { name: "Putar video: Unsafe source" });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
