const MAX_POSTER_WIDTH = 1280;
const MAX_POSTER_BYTES = 2 * 1024 * 1024;
const VIDEO_LOAD_TIMEOUT_MS = 15_000;

/** Capture the video's first decoded frame as a bounded JPEG file. */
export async function captureVideoPoster(file: File): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Video frame could not be decoded.")),
        VIDEO_LOAD_TIMEOUT_MS,
      );
      const finish = (callback: () => void) => {
        window.clearTimeout(timeout);
        callback();
      };

      video.addEventListener("loadeddata", () => finish(resolve), { once: true });
      video.addEventListener(
        "error",
        () => finish(() => reject(new Error("Video frame could not be decoded."))),
        { once: true },
      );
      video.load();
    });

    if (video.videoWidth <= 0 || video.videoHeight <= 0) {
      throw new Error("Video frame is unavailable.");
    }

    const scale = Math.min(1, MAX_POSTER_WIDTH / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Poster canvas is unavailable.");
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) =>
          result ? resolve(result) : reject(new Error("Poster image could not be encoded.")),
        "image/jpeg",
        0.8,
      );
    });

    if (blob.size > MAX_POSTER_BYTES) {
      throw new Error("Generated poster exceeds the 2 MB limit.");
    }

    return new File([blob], "video-poster.jpg", { type: "image/jpeg" });
  } finally {
    video.pause();
    video.removeAttribute("src");
    URL.revokeObjectURL(objectUrl);
  }
}
