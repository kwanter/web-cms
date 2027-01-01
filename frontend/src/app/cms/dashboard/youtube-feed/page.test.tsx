import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import YoutubeFeedPage from "./page";

const api = vi.hoisted(() => ({
  getYoutubeFeedStatus: vi.fn(),
  listYoutubeItems: vi.fn(),
  syncYoutubeFeed: vi.fn(),
  adminUpdateSettings: vi.fn(),
}));
vi.mock("@/lib/cms-admin-client", () => api);
vi.mock("next/navigation", async () => {
  const { nextNavigationMock } = await import("@/test-utils/cms-page-mocks");
  return nextNavigationMock("/cms/dashboard/youtube-feed");
});

const saved = "https://www.youtube.com/feeds/videos.xml?channel_id=old";
const draft = "https://www.youtube.com/feeds/videos.xml?channel_id=new";
beforeEach(() => {
  vi.resetAllMocks();
  api.getYoutubeFeedStatus.mockResolvedValue({ data: null, stats: { total: 3, active: 1 }, feed_url: saved });
  api.listYoutubeItems.mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, total: 0, per_page: 12 } });
  api.syncYoutubeFeed.mockResolvedValue({ synced_count: 2 });
});
afterEach(cleanup);

it("saves the trimmed URL before syncing and reloads status and items", async () => {
  render(<YoutubeFeedPage />);
  const input = await screen.findByDisplayValue(saved);
  const save = screen.getByRole("button", { name: "Simpan & Sinkronkan" });
  expect(save).toBeDisabled();
  fireEvent.change(input, { target: { value: `  ${draft}  ` } });
  api.getYoutubeFeedStatus.mockResolvedValue({ data: null, stats: { total: 5, active: 2 }, feed_url: draft });
  fireEvent.click(save);

  expect(await screen.findByText(/disimpan dan disinkronkan: 2 video/i)).toBeVisible();
  expect(api.adminUpdateSettings).toHaveBeenCalledWith({ youtube_feed_url: draft });
  expect(api.adminUpdateSettings).toHaveBeenCalledBefore(api.syncYoutubeFeed);
  expect(await screen.findByText("2 aktif / 5 item tersimpan")).toBeVisible();
  expect(input).toHaveValue(draft);
  expect(save).toBeDisabled();
  await waitFor(() => expect(api.listYoutubeItems).toHaveBeenCalledTimes(2));
});

it("retains a failed draft for correction and cancels without starting a sync", async () => {
  api.adminUpdateSettings.mockRejectedValue(new Error("URL tidak valid"));
  render(<YoutubeFeedPage />);
  const input = await screen.findByDisplayValue(saved);
  fireEvent.change(input, { target: { value: draft } });
  fireEvent.click(screen.getByRole("button", { name: "Simpan & Sinkronkan" }));

  expect(await screen.findByText("URL tidak valid")).toBeVisible();
  expect(input).toHaveValue(draft);
  fireEvent.click(screen.getByRole("button", { name: "Batalkan" }));
  expect(input).toHaveValue(saved);
  expect(api.syncYoutubeFeed).not.toHaveBeenCalled();
});

it("reports a manual sync failure and allows a retry without saving settings", async () => {
  api.syncYoutubeFeed.mockRejectedValueOnce(new Error("Feed gagal"));
  render(<YoutubeFeedPage />);
  await screen.findByDisplayValue(saved);
  const sync = screen.getByRole("button", { name: "Sinkronisasi Sekarang" });
  fireEvent.click(sync);
  expect(await screen.findByText("Feed gagal")).toBeVisible();
  fireEvent.click(sync);
  expect(await screen.findByText(/Sinkronisasi selesai: 2 video/)).toBeVisible();
  expect(screen.queryByText("Feed gagal")).toBeNull();
  expect(api.adminUpdateSettings).not.toHaveBeenCalled();
});
