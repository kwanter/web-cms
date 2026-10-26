import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PublicTranslationProvider,
  usePublicTranslation,
} from "@/components/public/translation/public-translation";
import { LANGUAGE_PREFERENCE_STORAGE_KEY, TRANSLATE_HOST_ELEMENT_ID } from "@/lib/gtranslate";

const nav = vi.hoisted(() => ({ pathname: "/" as string | null }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
}));

const runtime = vi.hoisted(() => ({
  translateDocument: vi.fn(),
  installHardNavigationGuard: vi.fn(),
  reloadDocument: vi.fn(),
  subscribeToProviderState: vi.fn(),
}));

vi.mock("@/lib/gtranslate-runtime", () => runtime);

const UNINSTALL = vi.fn();

/** A visible control, so the tests exercise the same path the widget uses. */
function Control() {
  const translation = usePublicTranslation();
  if (!translation) return <p>no runtime</p>;

  const { status, selection, available, selectLanguage } = translation;
  if (!available) return <p>no control</p>;
  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="selection">{selection}</p>
      <button type="button" onClick={() => selectLanguage("en")}>
        to-english
      </button>
      <button type="button" onClick={() => selectLanguage("id")}>
        to-indonesian
      </button>
    </div>
  );
}

/** Chooses a language from a click, to model a control outside the public shell. */
function AutoSelect({ language }: { language: "id" | "en" }) {
  const selectLanguage = usePublicTranslation()?.selectLanguage;
  return (
    <button type="button" onClick={() => selectLanguage?.(language)}>
      auto-select
    </button>
  );
}

const storage = {
  getItem: vi.fn<(key: string) => string | null>(() => null),
  setItem: vi.fn<(key: string, value: string) => void>(),
  removeItem: vi.fn<(key: string) => void>(),
};

describe("public translation runtime", () => {
  beforeEach(() => {
    nav.pathname = "/";
    document.documentElement.lang = "id";
    storage.getItem.mockReset();
    storage.getItem.mockReturnValue(null);
    storage.setItem.mockReset();
    storage.removeItem.mockReset();
    vi.stubGlobal("localStorage", storage);
    runtime.translateDocument.mockReset();
    runtime.translateDocument.mockResolvedValue(true);
    runtime.installHardNavigationGuard.mockReset();
    runtime.installHardNavigationGuard.mockReturnValue(UNINSTALL);
    runtime.reloadDocument.mockReset();
    runtime.subscribeToProviderState.mockReset();
    runtime.subscribeToProviderState.mockReturnValue(vi.fn());
    UNINSTALL.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderRuntime() {
    return render(
      <PublicTranslationProvider>
        <Control />
      </PublicTranslationProvider>,
    );
  }

  it("mounts the provider host for published pages and nothing else", () => {
    const { container } = renderRuntime();

    const host = container.querySelector(`#${TRANSLATE_HOST_ELEMENT_ID}`);
    expect(host).not.toBeNull();
    expect(host?.querySelector(".gtranslate_wrapper")).not.toBeNull();
    expect(host?.getAttribute("aria-hidden")).toBe("true");
    expect(host?.classList.contains("notranslate")).toBe(false);
  });

  it("loads no external resource until the visitor asks for English", () => {
    renderRuntime();

    expect(runtime.translateDocument).not.toHaveBeenCalled();
    expect(screen.getByTestId("status")).toHaveTextContent("idle");
    expect(screen.getByTestId("selection")).toHaveTextContent("id");
  });

  it("never runs the provider on the CMS, the API or a draft preview", () => {
    for (const pathname of ["/preview/posts/12", "/cms/dashboard", "/api/v1/posts", "/maintenance"]) {
      nav.pathname = pathname;
      const { container } = renderRuntime();

      expect(container.querySelector(`#${TRANSLATE_HOST_ELEMENT_ID}`)).toBeNull();
      expect(screen.getByText("no control")).toBeInTheDocument();
      cleanup();
    }

    expect(runtime.translateDocument).not.toHaveBeenCalled();
  });

  it("keeps the provider off a draft preview even when the visitor already chose English", async () => {
    nav.pathname = "/preview/posts/12";
    storage.getItem.mockReturnValue("en");

    renderRuntime();

    await waitFor(() => expect(screen.getByText("no control")).toBeInTheDocument());
    expect(runtime.translateDocument).not.toHaveBeenCalled();
  });

  it("resumes the visitor's choice on a later public page load", async () => {
    nav.pathname = "/berita";
    storage.getItem.mockReturnValue("en");

    renderRuntime();

    await waitFor(() => expect(runtime.translateDocument).toHaveBeenCalledTimes(1));
    expect(runtime.translateDocument).toHaveBeenCalledWith(expect.anything(), "en");
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("active"));
    expect(screen.getByTestId("selection")).toHaveTextContent("en");
  });

  it("shows a remembered choice as pending until confirmed and retries neither on rerender nor a failed attempt", async () => {
    storage.getItem.mockReturnValue("en");
    let finish!: (confirmed: boolean) => void;
    runtime.translateDocument.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { rerender } = renderRuntime();
    expect(screen.getByTestId("status")).toHaveTextContent("loading");
    expect(screen.getByTestId("selection")).toHaveTextContent("en");
    await act(async () => finish(false));
    expect(screen.getByTestId("status")).toHaveTextContent("idle");
    expect(screen.getByTestId("selection")).toHaveTextContent("id");
    rerender(<PublicTranslationProvider><Control /></PublicTranslationProvider>);
    expect(runtime.translateDocument).toHaveBeenCalledTimes(1);
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it("records the choice and translates when English is selected", async () => {
    renderRuntime();

    screen.getByRole("button", { name: "to-english" }).click();

    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("active"));
    expect(storage.setItem).toHaveBeenCalledWith(LANGUAGE_PREFERENCE_STORAGE_KEY, "en");
    expect(runtime.translateDocument).toHaveBeenCalledWith(expect.anything(), "en");
    expect(screen.getByTestId("selection")).toHaveTextContent("en");
  });

  it("shows the pending choice but never claims English before the provider confirmed it", async () => {
    let confirm: ((confirmed: boolean) => void) | undefined;
    runtime.translateDocument.mockReturnValue(
      new Promise<boolean>((resolve) => {
        confirm = resolve;
      }),
    );

    renderRuntime();
    screen.getByRole("button", { name: "to-english" }).click();

    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("loading"));
    expect(screen.getByTestId("selection")).toHaveTextContent("en");

    confirm?.(true);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("active"));
  });

  it("falls back to Indonesian, and keeps the choice, when the translation cannot be proven", async () => {
    runtime.translateDocument.mockResolvedValue(false);

    renderRuntime();
    screen.getByRole("button", { name: "to-english" }).click();

    await waitFor(() => expect(runtime.translateDocument).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("idle"));
    expect(screen.getByTestId("selection")).toHaveTextContent("id");
    // The visitor asked for English once; a transient failure must not silently
    // drop that choice, and every page load retries exactly once.
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it("clears the record and reloads when Indonesian cannot be restored in place", async () => {
    storage.getItem.mockReturnValue("en");
    runtime.translateDocument.mockImplementation((_ctx: unknown, language: string) =>
      Promise.resolve(language === "en"),
    );

    renderRuntime();
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("active"));

    runtime.translateDocument.mockResolvedValue(false);
    screen.getByRole("button", { name: "to-indonesian" }).click();

    await waitFor(() => expect(runtime.reloadDocument).toHaveBeenCalledTimes(1));
    expect(runtime.translateDocument).toHaveBeenLastCalledWith(expect.anything(), "id");
    expect(storage.removeItem).toHaveBeenCalledWith(LANGUAGE_PREFERENCE_STORAGE_KEY);
  });

  it("returns to Indonesian without dropping the visitor back to a reload when it works", async () => {
    storage.getItem.mockReturnValue("en");
    runtime.translateDocument.mockResolvedValue(true);

    renderRuntime();
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("active"));

    screen.getByRole("button", { name: "to-indonesian" }).click();

    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("idle"));
    expect(runtime.reloadDocument).not.toHaveBeenCalled();
    expect(storage.removeItem).toHaveBeenCalledWith(LANGUAGE_PREFERENCE_STORAGE_KEY);
    expect(screen.getByTestId("selection")).toHaveTextContent("id");
  });

  it("takes over link navigation only while the document is translated", async () => {
    renderRuntime();
    expect(runtime.installHardNavigationGuard).not.toHaveBeenCalled();

    screen.getByRole("button", { name: "to-english" }).click();
    await waitFor(() => expect(runtime.installHardNavigationGuard).toHaveBeenCalledTimes(1));

    screen.getByRole("button", { name: "to-indonesian" }).click();
    await waitFor(() => expect(UNINSTALL).toHaveBeenCalledTimes(1));
  });

  it("ignores a language request made on a route the provider may not run on", async () => {
    nav.pathname = "/preview/posts/12";

    render(
      <PublicTranslationProvider>
        <AutoSelect language="en" />
      </PublicTranslationProvider>,
    );
    screen.getByRole("button", { name: "auto-select" }).click();

    await waitFor(() => expect(screen.getByRole("button", { name: "auto-select" })).toBeInTheDocument());
    expect(runtime.translateDocument).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("stops claiming English when the provider gives the document back", async () => {
    let report: ((language: string) => void) | undefined;
    runtime.subscribeToProviderState.mockImplementation(
      (_ctx: unknown, listener: (language: string) => void) => {
        report = listener;
        return vi.fn();
      },
    );

    renderRuntime();
    screen.getByRole("button", { name: "to-english" }).click();
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("active"));

    act(() => report?.("id"));

    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("idle"));
    expect(screen.getByTestId("selection")).toHaveTextContent("id");
    expect(UNINSTALL).toHaveBeenCalledTimes(1);
  });

  it("hands a detached control nothing to drive", () => {
    render(<Control />);

    expect(screen.getByText("no runtime")).toBeInTheDocument();
    expect(runtime.translateDocument).not.toHaveBeenCalled();
  });

  it("ignores cross-tab storage changes instead of stranding the control on loading", async () => {
    renderRuntime();

    storage.getItem.mockReturnValue("en");
    window.dispatchEvent(new StorageEvent("storage", { key: LANGUAGE_PREFERENCE_STORAGE_KEY }));
    await act(async () => {});

    expect(screen.getByTestId("status")).toHaveTextContent("idle");
    expect(screen.getByTestId("selection")).toHaveTextContent("id");
    expect(runtime.translateDocument).not.toHaveBeenCalled();
  });
});
