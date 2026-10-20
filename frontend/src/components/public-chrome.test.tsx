import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PublicChrome } from "@/components/public-chrome";

import type { ChromeViewModel } from "@/lib/cms-types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/berita",
}));

vi.mock("@/components/visitor-tracker", () => ({
  default: () => null,
  VisitorTracker: () => null,
}));

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

const publicChromeProps: ChromeViewModel = {
  settings: {
    title: "PN Tanah Grogot",
    formalTitle: "Mahkamah Agung",
    tagline: "Portal publik",
    phone: "(0543) 21012",
    email: "pn@example.test",
    address: "Jl. Sudirman",
    serviceHours: "08.00 - 16.00 WITA",
    officeHoursText: "",
    sidebarNotes: "",
    waNumber: "",
    socialLinks: {},
    footerLinks: {},
    footerAphLinks: {},
    footerLayananLinks: {},
    footerContactItems: {},
    footerMapEmbed: "",
    sidebarLinks: {},
    surveyFormUrl: "",
    maklumatAssets: {},
    accessibilityDefaults: {},
    accessibility: {
      enabled: true,
      defaultFontScale: 1,
      defaultContrast: "normal",
      defaultMotion: "system",
      features: {
        skipLinks: true,
        readingGuide: true,
        focusMode: true,
        dyslexiaFont: true,
      },
    },
    textToSpeech: {
      enabled: true,
      provider: "browser",
      voice: "",
      rate: 1,
      pitch: 1,
      hoverEnabled: true,
      hoverDelayMs: 700,
      selectionEnabled: true,
      maxChars: 300,
      ignoreSelectors: [".accessibility-widget"],
    },
    visitorStats: {
      total: 10,
      today: 1,
      week: 3,
      month: 8,
      year: 50,
    },
    serviceHoursMonThu: "08:30 - 16:00 WITA",
    breakHoursMonThu: "12:00 - 13:00 WITA",
    serviceHoursFri: "08:30 - 16:30 WITA",
    breakHoursFri: "11:30 - 13:00 WITA",
    maintenanceEnabled: false,
    maintenanceMessage: null,
  },
  headerMenu: [
    {
      label: "Publikasi",
      href: "/berita",
      children: [
        {
          label: "Pengumuman",
          href: "/pengumuman",
        },
        {
          label: "Portal Eksternal",
          href: "https://example.test",
          target: "_blank",
        },
      ],
    },
  ],
  footerMenu: [
    {
      label: "Hubungi Kami",
      href: "/hubungi-kami",
    },
  ],
};

function renderPublicChrome() {
  cleanup();
  window.localStorage.clear();
  return render(
    <PublicChrome {...publicChromeProps}>
      <div>Konten</div>
    </PublicChrome>,
  );
}

describe("public chrome", () => {
  it("labels the related links footer column consistently on desktop and mobile", () => {
    const { container } = renderPublicChrome();

    expect(container.querySelector(".footer-desktop-only nav h3")).toHaveTextContent("Tautan Terkait");
    expect(container.querySelector(".footer-mobile-only details summary")).toHaveTextContent("Tautan Terkait");
  });

  it("renders nested header navigation and footer links", async () => {
    const user = userEvent.setup();
    renderPublicChrome();

    // Parent nav items are disclosure buttons (nav-shared.tsx); the panel
    // behind them keeps a "Kunjungi <label> →" link for the parent's own URL.
    const publikasiToggle = screen.getByRole("button", { name: "Publikasi" });
    await user.click(publikasiToggle);

    expect(publikasiToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Kunjungi Publikasi →" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pengumuman" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Portal Eksternal" })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "Hubungi Kami" })).toBeInTheDocument();
  });

  it("renders the floating accessibility trigger collapsed by default", () => {
    renderPublicChrome();

    const trigger = screen.getByRole("button", { name: /aksesibilitas/i });

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls", "accessibility-panel");
    expect(screen.queryByText("Pengaturan aksesibilitas")).not.toBeInTheDocument();
  });

  it("opens and closes the accessibility settings panel", async () => {
    const user = userEvent.setup();
    renderPublicChrome();

    const trigger = screen.getByRole("button", { name: /aksesibilitas/i });
    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Pengaturan aksesibilitas")).toBeInTheDocument();
    expect(screen.getByLabelText("Ukuran teks")).toBeInTheDocument();
    expect(screen.getByLabelText("Kontras")).toBeInTheDocument();
    expect(screen.getByLabelText("Tampilkan skip link")).toBeInTheDocument();
    expect(screen.getByLabelText("Panduan baca")).toBeInTheDocument();
    expect(screen.getByLabelText("Mode fokus keyboard")).toBeInTheDocument();
    expect(screen.getByLabelText("Font ramah disleksia")).toBeInTheDocument();
    expect(screen.getByLabelText("Baca teks dengan suara")).toBeInTheDocument();
    expect(screen.getByLabelText("Baca saat kursor berhenti di teks")).toBeInTheDocument();
    expect(screen.getByLabelText("Baca teks yang dipilih")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reset/i })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Pengaturan aksesibilitas")).not.toBeInTheDocument();
  });

  it("applies public accessibility feature toggles from the widget", async () => {
    const user = userEvent.setup();
    renderPublicChrome();

    await user.click(screen.getByRole("button", { name: /aksesibilitas/i }));

    const skipLinkToggle = screen.getByLabelText("Tampilkan skip link");
    expect(document.body.dataset.skipLink).toBe("true");
    await user.click(skipLinkToggle);
    expect(document.body.dataset.skipLink).toBe("false");

    await user.click(screen.getByLabelText("Panduan baca"));
    expect(document.body.dataset.readingGuide).toBe("true");
    expect(screen.getByTestId("accessibility-reading-guide")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Mode fokus keyboard"));
    expect(document.body.dataset.focusMode).toBe("true");

    await user.click(screen.getByLabelText("Font ramah disleksia"));
    expect(document.body.dataset.dyslexiaFont).toBe("true");
  });

  it("speaks selected text when text to speech is enabled", async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    const user = userEvent.setup();
    const originalSpeech = window.speechSynthesis;
    const originalUtterance = window.SpeechSynthesisUtterance;

    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { speak, cancel, getVoices: () => [] },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: vi.fn(function MockUtterance(this: SpeechSynthesisUtterance, text: string) {
        this.text = text;
      }),
    });

    renderPublicChrome();
    await user.click(screen.getByRole("button", { name: /aksesibilitas/i }));

    const selection = {
      toString: () => "Teks pilihan untuk dibacakan",
      rangeCount: 1,
      getRangeAt: () => ({
        commonAncestorContainer: document.body,
        getBoundingClientRect: () => ({ left: 10, top: 10, width: 100, height: 20, right: 110, bottom: 30 }),
      }),
    } as unknown as Selection;
    vi.spyOn(window, "getSelection").mockReturnValue(selection);

    document.dispatchEvent(new Event("selectionchange"));
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    await user.click(await screen.findByRole("button", { name: /dengarkan pilihan/i }));

    expect(cancel).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);

    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: originalSpeech });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: originalUtterance });
  });
});

describe("public chrome translation runtime", () => {
  it("mounts the shared translation host once, for the whole shell", () => {
    const { container } = renderPublicChrome();

    // One host, owned by the shell: the visible language control only exists in
    // the home sidebar, but the runtime — and therefore a resumed translation —
    // has to be present on every published page.
    expect(container.querySelectorAll("#pn-translate-host")).toHaveLength(1);
    const host = container.querySelector("#pn-translate-host");
    expect(host?.querySelector(".gtranslate_wrapper")).not.toBeNull();
    expect(host?.getAttribute("aria-hidden")).toBe("true");
  });

  it("fetches nothing from the provider while the page is not translated", () => {
    const { container } = renderPublicChrome();

    expect(container.querySelector('script[src*="gtranslate"]')).toBeNull();
    expect(document.querySelector('script[src*="gtranslate"]')).toBeNull();
  });
});
