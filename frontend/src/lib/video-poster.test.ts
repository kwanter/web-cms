import { afterEach, describe, expect, it, vi } from "vitest";

import { captureVideoPoster } from "./video-poster";

describe("captureVideoPoster", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("encodes the first decoded frame as a bounded JPEG and revokes the object URL", async () => {
    const createObjectURL = vi.fn(() => "blob:video-source");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => {
      callback(new Blob(["poster"], { type: "image/jpeg" }));
    });
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(function (this: HTMLMediaElement) {
      queueMicrotask(() => this.dispatchEvent(new Event("loadeddata")));
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { configurable: true, value: 1920 });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { configurable: true, value: 1080 });

    const poster = await captureVideoPoster(new File(["video"], "court.mp4", { type: "video/mp4" }));

    expect(poster).toBeInstanceOf(File);
    expect(poster.name).toBe("video-poster.jpg");
    expect(poster.type).toBe("image/jpeg");
    expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLVideoElement), 0, 0, 1280, 720);
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:video-source");
  });

  it("rejects undecodable media and still revokes its object URL", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:broken-video"),
      revokeObjectURL,
    });
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(function (this: HTMLMediaElement) {
      queueMicrotask(() => this.dispatchEvent(new Event("error")));
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    await expect(
      captureVideoPoster(new File(["broken"], "broken.mp4", { type: "video/mp4" })),
    ).rejects.toThrow("Video frame could not be decoded.");

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:broken-video");
  });

  it("rejects a video with no decoded frame and revokes its object URL", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:empty-video"),
      revokeObjectURL,
    });
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(function (this: HTMLMediaElement) {
      queueMicrotask(() => this.dispatchEvent(new Event("loadeddata")));
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { configurable: true, value: 0 });
    Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { configurable: true, value: 0 });

    await expect(
      captureVideoPoster(new File(["empty"], "empty.mp4", { type: "video/mp4" })),
    ).rejects.toThrow("Video frame is unavailable.");

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:empty-video");
  });
});
