import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GalleryViewer } from "@/components/gallery-viewer";

const COUNTS = { all: 1, photo: 0, video: 1 };

describe("GalleryViewer", () => {
  afterEach(cleanup);

  it("opens an uploaded video in a controlled dialog and unmounts it on close", () => {
    render(
      <GalleryViewer
        activeType="all"
        counts={COUNTS}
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
        activeType="all"
        counts={COUNTS}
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
        activeType="all"
        counts={COUNTS}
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
        activeType="all"
        counts={COUNTS}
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

describe("GalleryViewer tabs", () => {
  afterEach(cleanup);

  const items = [
    { title: "Foto", image: "/foto.jpg", mediaType: "image" as const },
    {
      title: "Video",
      image: "/poster.jpg",
      mediaType: "video_upload" as const,
      videoSrc: "https://api.example.test/storage/v.mp4",
    },
  ];

  it("renders tabs as links so the server can narrow the collection", () => {
    render(
      <GalleryViewer
        items={items}
        activeType="photo"
        counts={{ all: 14, photo: 13, video: 1 }}
      />,
    );

    const photo = screen.getByRole("link", { name: /Foto/ });
    expect(photo.getAttribute("href")).toBe("/galeri?type=photo");
    expect(photo.getAttribute("aria-current")).toBe("page");

    const all = screen.getByRole("link", { name: /Semua/ });
    expect(all.getAttribute("href")).toBe("/galeri");
    expect(all.getAttribute("aria-current")).toBeNull();

    expect(screen.getByRole("link", { name: /Video/ }).getAttribute("href")).toBe(
      "/galeri?type=video",
    );
  });

  it("labels the tabs with the counts the server reported, not the page slice", () => {
    render(
      <GalleryViewer
        items={items}
        activeType="all"
        counts={{ all: 14, photo: 13, video: 1 }}
      />,
    );

    expect(screen.getByRole("link", { name: /Semua/ }).textContent).toContain("14");
    expect(screen.getByRole("link", { name: /Foto/ }).textContent).toContain("13");
    expect(screen.getByRole("link", { name: /Video/ }).textContent).toContain("1");
  });

  it("says what is missing for the tab the reader is on", () => {
    const { rerender } = render(
      <GalleryViewer items={[]} activeType="all" counts={{ all: 0, photo: 0, video: 0 }} />,
    );
    expect(screen.getByText("Belum ada foto atau video dalam galeri.")).toBeTruthy();

    rerender(
      <GalleryViewer items={[]} activeType="video" counts={{ all: 13, photo: 13, video: 0 }} />,
    );
    expect(screen.getByText("Belum ada video dalam galeri.")).toBeTruthy();
  });
});

describe("GalleryViewer video dialog", () => {
  afterEach(cleanup);

  const video = {
    title: "Sidang",
    image: "/poster.jpg",
    mediaType: "video_upload" as const,
    videoSrc: "https://api.example.test/storage/sidang.mp4",
  };

  const renderViewer = (items: (typeof video)[]) =>
    render(<GalleryViewer items={items} activeType="video" counts={{ all: 1, photo: 0, video: 1 }} />);

  it("closes the player when the video leaves the collection", () => {
    const { rerender } = renderViewer([video]);
    fireEvent.click(screen.getByRole("button", { name: "Putar video: Sidang" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(
      <GalleryViewer items={[]} activeType="video" counts={{ all: 0, photo: 0, video: 0 }} />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the player when the source it was opened with is replaced", () => {
    const { rerender } = renderViewer([video]);
    fireEvent.click(screen.getByRole("button", { name: "Putar video: Sidang" }));

    rerender(
      <GalleryViewer
        items={[{ ...video, videoSrc: "https://api.example.test/storage/sidang-v2.mp4" }]}
        activeType="video"
        counts={{ all: 1, photo: 0, video: 1 }}
      />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
