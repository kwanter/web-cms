import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import WordPressImportPage from "./page";

const api = vi.hoisted(() => ({
  getWordPressImportStatus: vi.fn(),
  analyzeWordPressImport: vi.fn(),
  dryRunWordPressImport: vi.fn(),
  runWordPressImport: vi.fn(),
  dispatchWordPressMediaImport: vi.fn(),
}));
vi.mock("@/lib/cms-admin-client", () => api);

const source = "https://archive.example.test";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_WORDPRESS_IMPORT_ENABLED", "true");
  api.getWordPressImportStatus.mockResolvedValue({ default_base_url: source, latest: null, data: [] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

async function openImporter() {
  render(<WordPressImportPage />);
  fireEvent.change(await screen.findByRole("textbox", { name: /Base URL/ }), { target: { value: source } });
}

it("analyzes the selected source and shows its warnings without importing", async () => {
  api.analyzeWordPressImport.mockResolvedValue({
    base_url: source, posts_count: 4, pages_count: 0, media_count: 7,
    categories: [{ id: 1, name: "Info", slug: "info", count: 4, mapped_to: "berita" }],
    tags: [], warnings: ["Periksa kategori"], sample_posts: [],
  });
  await openImporter();
  fireEvent.click(screen.getByRole("button", { name: /Analisis sumber/ }));
  expect(await screen.findByText("Periksa kategori")).toBeVisible();
  expect(screen.getByText(/Info → berita/)).toBeVisible();
  expect(api.analyzeWordPressImport).toHaveBeenCalledWith({ base_url: source });
  expect(api.runWordPressImport).not.toHaveBeenCalled();
  expect(api.dispatchWordPressMediaImport).not.toHaveBeenCalled();
});

it("keeps dry runs separate, caps browser imports at 20 and requires media to be off", async () => {
  api.dryRunWordPressImport.mockResolvedValue({ data: { id: 43 } });
  api.runWordPressImport.mockResolvedValue({ data: { id: 44 } });
  await openImporter();
  const batch = screen.getByRole("spinbutton", { name: /Limit batch/ });
  fireEvent.change(batch, { target: { value: "21" } });
  expect(screen.getByRole("button", { name: /Import 21 konten/ })).toBeDisabled();
  fireEvent.change(batch, { target: { value: "20" } });
  const skipMedia = screen.getByRole("checkbox", { name: /Tanpa media/ });
  fireEvent.click(skipMedia);
  const submit = screen.getByRole("button", { name: /Import 20 konten/ });
  expect(submit).toBeDisabled();
  fireEvent.click(skipMedia);
  fireEvent.click(screen.getByRole("button", { name: /Simulasi dry run/ }));

  expect(await screen.findByText("Dry-run selesai. Run #43")).toBeVisible();
  const payload = { base_url: source, limit: 20, no_media: true, force: false, only_type: "post", with_pages: false };
  expect(api.dryRunWordPressImport).toHaveBeenCalledWith(payload);
  expect(api.runWordPressImport).not.toHaveBeenCalled();
  fireEvent.click(submit);
  expect(await screen.findByText("Import selesai. Run #44")).toBeVisible();
  expect(api.runWordPressImport).toHaveBeenCalledWith(payload);
});

it("bounds the separate media queue and preserves the requested page after an error", async () => {
  api.dispatchWordPressMediaImport.mockRejectedValueOnce(new Error("Antrean gagal"))
    .mockResolvedValueOnce({ message: "Antrean siap.", page: 3, limit: 500, only_type: "post" });
  await openImporter();
  const count = screen.getByRole("spinbutton", { name: /Limit media/ });
  fireEvent.change(screen.getByRole("spinbutton", { name: /Page media/ }), { target: { value: "3" } });
  const enqueue = screen.getByRole("button", { name: /Import media page 3/ });
  fireEvent.change(count, { target: { value: "501" } });
  expect(enqueue).toBeDisabled();
  fireEvent.change(count, { target: { value: "500" } });
  fireEvent.click(enqueue);
  expect(await screen.findByText("Antrean gagal")).toBeVisible();
  fireEvent.click(enqueue);
  expect(await screen.findByText(/Antrean siap. Page 3, limit 500/)).toBeVisible();
  expect(api.dispatchWordPressMediaImport).toHaveBeenLastCalledWith({
    base_url: source, page: 3, limit: 500, force: false, only_type: "post", with_pages: false,
  });
  expect(api.runWordPressImport).not.toHaveBeenCalled();
});
