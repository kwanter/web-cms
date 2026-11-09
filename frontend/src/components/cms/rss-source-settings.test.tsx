import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms-admin-client", () => ({
  adminRequest: vi.fn(),
  adminUpdateSettings: vi.fn(),
}));

import { adminRequest, adminUpdateSettings } from "@/lib/cms-admin-client";

import { RssSourceSettings } from "./rss-source-settings";

const sources = {
  "Berita MA": "https://court.example/ma.xml",
  "Berita Badilum": "https://court.example/badilum.xml",
  "Pengumuman MA": "https://court.example/ma-ann.xml",
  "Pengumuman Badilum": "https://court.example/badilum-ann.xml",
  "Berita PT Samarinda": "https://court.example/pt-news",
  "Pengumuman PT Samarinda": "https://court.example/pt-ann",
};

beforeEach(() => {
  vi.mocked(adminRequest).mockReset();
  vi.mocked(adminUpdateSettings).mockReset().mockResolvedValue({ message: "ok" });
  vi.mocked(adminRequest).mockResolvedValue({ integrations: [{ key: "rss_sources", value: JSON.stringify(sources) }] });
});
afterEach(cleanup);

describe("editable judicial source names and URLs", () => {
  it("saves a renamed PT and URL without changing the other sources or order", async () => {
    render(<RssSourceSettings />);
    const name = await screen.findByLabelText("Nama sumber 5");
    fireEvent.change(name, { target: { value: "Berita PT Nama Baru" } });
    fireEvent.change(screen.getByLabelText("URL sumber 5"), { target: { value: "https://new-court.example/news" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan sumber" }));
    await waitFor(() => expect(adminUpdateSettings).toHaveBeenCalledTimes(1));
    const saved = JSON.parse(vi.mocked(adminUpdateSettings).mock.calls[0][0].rss_sources);
    expect(Object.keys(saved)).toEqual([...Object.keys(sources).slice(0, 4), "Berita PT Nama Baru", "Pengumuman PT Samarinda"]);
    expect(saved["Berita PT Nama Baru"]).toBe("https://new-court.example/news");
    expect(saved["Berita MA"]).toBe(sources["Berita MA"]);
  });

  it("rejects duplicate labels without losing a configured feed", async () => {
    render(<RssSourceSettings />);
    fireEvent.change(await screen.findByLabelText("Nama sumber 5"), { target: { value: "Berita MA" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan sumber" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/unik/i);
    expect(adminUpdateSettings).not.toHaveBeenCalled();
  });

  it("does not offer saving after a failed settings load", async () => {
    vi.mocked(adminRequest).mockRejectedValue(new Error("offline"));
    render(<RssSourceSettings />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan sumber" })).not.toBeInTheDocument();
    expect(adminUpdateSettings).not.toHaveBeenCalled();
  });

  it("rejects an unsafe source URL before saving", async () => {
    render(<RssSourceSettings />);
    fireEvent.change(await screen.findByLabelText("URL sumber 5"), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan sumber" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/URL/);
    expect(adminUpdateSettings).not.toHaveBeenCalled();
  });

  it("sends one settings write when Simpan sumber is clicked twice in one task", async () => {
    const pending = Promise.withResolvers<{ message: string }>();
    vi.mocked(adminUpdateSettings).mockReturnValue(pending.promise);
    render(<RssSourceSettings />);
    await screen.findByLabelText("Nama sumber 5");

    const submit = screen.getByRole("button", { name: "Simpan sumber" });
    // Both clicks land before React re-renders the disabled button, so only the
    // synchronous guard can stop the second write.
    act(() => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });

    expect(adminUpdateSettings).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ message: "ok" });
      await pending.promise;
    });
    expect(await screen.findByText("Sumber berhasil disimpan.")).toBeInTheDocument();
  });
});
