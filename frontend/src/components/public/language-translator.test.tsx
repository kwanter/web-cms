import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageTranslator } from "@/components/public/language-translator";
import { PublicTranslationProvider } from "@/components/public/translation/public-translation";
import {
  LANGUAGE_PREFERENCE_STORAGE_KEY,
  TRANSLATE_HOST_ELEMENT_ID,
  TRANSLATION_LANGUAGE_CHOICES,
} from "@/lib/gtranslate";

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

const storage = {
  getItem: vi.fn<(key: string) => string | null>(() => null),
  setItem: vi.fn<(key: string, value: string) => void>(),
  removeItem: vi.fn<(key: string) => void>(),
};

/**
 * The visitor-facing control.
 *
 * Every string the widget used to show — the status line, the "Indonesian is
 * authoritative" note and the privacy details — was removed by operator
 * decision: the card now carries a language control and nothing else. These
 * tests pin that *and* the parts that must survive: the opt-in before any
 * external resource, and the honesty of the control's own value.
 */
describe("public language control", () => {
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
    runtime.installHardNavigationGuard.mockReturnValue(vi.fn());
    runtime.reloadDocument.mockReset();
    runtime.subscribeToProviderState.mockReset();
    runtime.subscribeToProviderState.mockReturnValue(vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderWidget() {
    return render(
      <PublicTranslationProvider>
        <LanguageTranslator />
      </PublicTranslationProvider>,
    );
  }

  function control(): HTMLSelectElement {
    return screen.getByRole("combobox") as HTMLSelectElement;
  }

  it("offers a language control and no explanatory copy at all", () => {
    renderWidget();

    expect(screen.getByRole("heading", { name: "Terjemahan Halaman" })).toBeInTheDocument();
    expect(control()).toBeInTheDocument();

    for (const removed of [
      /Halaman ini disajikan/i,
      /Terjemahan otomatis/i,
      /menjadi acuan/i,
      /Informasi privasi/i,
      /pihak ketiga/i,
      /dikirim ke layanan/i,
    ]) {
      expect(screen.queryByText(removed), `removed copy is still rendered: ${removed}`).toBeNull();
    }
  });

  it("lists the Indonesian original first and English second", () => {
    renderWidget();

    expect(Array.from(control().options).map((option) => [option.value, option.textContent])).toEqual(
      TRANSLATION_LANGUAGE_CHOICES.map((choice) => [choice.value, choice.label]),
    );
  });

  it("is an accessible, labelled control", () => {
    renderWidget();

    const select = control();
    // The card is a language control, so its accessible name names the
    // language of the page rather than repeating the card's heading.
    expect(select).toHaveAccessibleName(/bahasa halaman/i);
    expect(select).not.toBeDisabled();
  });

  it("starts on Indonesian and fetches nothing from the provider", () => {
    const { container } = renderWidget();

    expect(control().value).toBe("id");
    expect(runtime.translateDocument).not.toHaveBeenCalled();
    expect(container.querySelector('script[src*="gtranslate"]')).toBeNull();
    expect(container.querySelector(".gt_selector")).toBeNull();
  });

  it("treats choosing English as the opt-in and translates the page", async () => {
    const user = userEvent.setup();
    renderWidget();

    await user.selectOptions(control(), "en");

    await waitFor(() => expect(control().value).toBe("en"));
    expect(storage.setItem).toHaveBeenCalledWith(LANGUAGE_PREFERENCE_STORAGE_KEY, "en");
    expect(runtime.translateDocument).toHaveBeenCalledWith(expect.anything(), "en");
  });

  it("goes back to Indonesian when the original is chosen again", async () => {
    const user = userEvent.setup();
    storage.getItem.mockReturnValue("en");
    renderWidget();

    await waitFor(() => expect(control().value).toBe("en"));

    runtime.translateDocument.mockResolvedValue(true);
    await user.selectOptions(control(), "id");

    await waitFor(() => expect(control().value).toBe("id"));
    expect(runtime.translateDocument).toHaveBeenLastCalledWith(expect.anything(), "id");
    expect(storage.removeItem).toHaveBeenCalledWith(LANGUAGE_PREFERENCE_STORAGE_KEY);
  });

  it("blocks the control while the change is in flight instead of claiming English early", async () => {
    const user = userEvent.setup();
    let confirm: ((confirmed: boolean) => void) | undefined;
    runtime.translateDocument.mockReturnValue(
      new Promise<boolean>((resolve) => {
        confirm = resolve;
      }),
    );

    renderWidget();
    await user.selectOptions(control(), "en");

    await waitFor(() => expect(control()).toBeDisabled());
    expect(control()).toHaveAttribute("aria-busy", "true");
    // The pending choice is shown, but nothing claims the page is English yet.
    expect(control().value).toBe("en");

    confirm?.(true);
    await waitFor(() => expect(control()).not.toBeDisabled());
  });

  it("shows Indonesian again when the translation could not be proven", async () => {
    const user = userEvent.setup();
    runtime.translateDocument.mockResolvedValue(false);

    renderWidget();
    await user.selectOptions(control(), "en");

    await waitFor(() => expect(control().value).toBe("id"));
    expect(runtime.installHardNavigationGuard).not.toHaveBeenCalled();
  });

  it("reflects a page that is already translated when it mounts", async () => {
    storage.getItem.mockReturnValue("en");

    renderWidget();

    await waitFor(() => expect(control().value).toBe("en"));
    expect(runtime.translateDocument).toHaveBeenCalledWith(expect.anything(), "en");
  });

  it("keeps its own control out of the provider's reach and the provider out of the card", () => {
    const { container } = renderWidget();

    expect(control().classList.contains("notranslate")).toBe(true);
    // The provider's host belongs to the shared shell, not to this card: the
    // card would otherwise be torn down on every route that has no sidebar.
    expect(container.querySelector(`.pn-translator #${TRANSLATE_HOST_ELEMENT_ID}`)).toBeNull();
  });

  it("returns to Indonesian when the provider takes the translation back", async () => {
    let report: ((language: string) => void) | undefined;
    runtime.subscribeToProviderState.mockImplementation(
      (_ctx: unknown, listener: (language: string) => void) => {
        report = listener;
        return vi.fn();
      },
    );

    const user = userEvent.setup();
    renderWidget();

    await user.selectOptions(control(), "en");
    await waitFor(() => expect(control().value).toBe("en"));

    act(() => report?.("id"));

    await waitFor(() => expect(control().value).toBe("id"));
  });

  it("renders no control where the provider may never run", () => {
    nav.pathname = "/preview/posts/12";

    const { container } = renderWidget();

    expect(container.querySelector(".pn-translator")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("renders no control outside the public shell, where no runtime exists", () => {
    const { container } = render(<LanguageTranslator />);

    expect(container.querySelector(".pn-translator")).toBeNull();
    expect(runtime.translateDocument).not.toHaveBeenCalled();
  });
});
