import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  GT_CONTROL_SELECTOR,
  GT_PREFERENCE_STORAGE_KEY,
  GT_SCRIPT_URL,
  GT_SOURCE_LANGUAGE,
  GT_SOURCE_OPTION,
  GT_TARGET_LANGUAGE,
  GT_TARGET_OPTION,
  GT_WRAPPER_SELECTOR,
  TRANSLATE_HOST_ELEMENT_ID,
} from "@/lib/gtranslate";
import {
  applyProviderLanguage,
  installHardNavigationGuard,
  loadProviderScript,
  rememberProviderLanguage,
  resetProviderPreference,
  shouldHardNavigate,
  subscribeToProviderState,
  translateDocument,
  waitForDocumentLanguage,
  waitForProviderControl,
  waitForProviderRuntime,
  type TranslationRuntimeContext,
} from "@/lib/gtranslate-runtime";

const FAST = { pollMs: 1, controlTimeoutMs: 500, languageTimeoutMs: 500 };

/**
 * The provider's own globals on `window`. jsdom does not declare them and the
 * runtime reads exactly this shape (`dropdown.js` sets `gt_translate_script`
 * and `lib.min.js` sets `__GT`).
 */
type ProviderGlobals = {
  __GT?: { translator?: unknown };
  gt_translate_script?: unknown;
};

const providerGlobals = window as unknown as ProviderGlobals;

function buildHost(): HTMLElement {
  document.body.innerHTML = `
    <div id="${TRANSLATE_HOST_ELEMENT_ID}">
      <div class="gtranslate_wrapper"></div>
    </div>
    <a id="internal" href="/berita">Berita</a>
    <a id="external" href="https://example.test/berita">External</a>
    <a id="blank" href="/berita" target="_blank">Blank</a>
    <a id="download" href="/berita.pdf" download>Download</a>
    <a id="hash" href="#top">Hash</a>
    <a id="mail" href="mailto:pn@example.test">Mail</a>
    <button id="action" type="button">Action</button>
    <div id="plain">plain</div>
  `;
  return document.getElementById(TRANSLATE_HOST_ELEMENT_ID) as HTMLElement;
}

type NavigateSpy = (href: string) => void;

function ctx(navigate?: NavigateSpy): TranslationRuntimeContext {
  return { document, window, navigate, ...FAST };
}

function clickOn(id: string, init: MouseEventInit = {}): MouseEvent {
  const target = document.getElementById(id) as Element;
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  target.dispatchEvent(event);
  return event;
}

/** jsdom has no PageTransitionEvent in some versions; only `persisted` matters. */
function dispatchPageShow(persisted: boolean): void {
  const event = new Event("pageshow");
  Object.defineProperty(event, "persisted", { value: persisted });
  window.dispatchEvent(event);
}

/** Lets queued MutationObserver records run. */
function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("gtranslate runtime: provider script loading", () => {
  beforeEach(() => {
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    buildHost();
    delete (window as { gtranslateSettings?: unknown }).gtranslateSettings;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the page free of external resources until it is called", () => {
    expect(document.querySelectorAll(`script[src="${GT_SCRIPT_URL}"]`)).toHaveLength(0);
    expect(document.body.innerHTML).not.toContain("gt_selector");
  });

  it("publishes the provider settings before injecting the script", async () => {
    const pending = loadProviderScript(ctx());
    const script = document.querySelector<HTMLScriptElement>(`script[src="${GT_SCRIPT_URL}"]`);

    expect(script).not.toBeNull();
    expect(script?.getAttribute("src")).toBe(GT_SCRIPT_URL);
    expect((window as { gtranslateSettings?: unknown }).gtranslateSettings).toMatchObject({
      default_language: "id",
      languages: ["id", "en"],
      wrapper_selector: GT_WRAPPER_SELECTOR,
    });

    script?.dispatchEvent(new Event("load"));
    await expect(pending).resolves.toBeUndefined();
  });

  it("never injects the provider twice", async () => {
    const first = loadProviderScript(ctx());
    document.querySelector<HTMLScriptElement>(`script[src="${GT_SCRIPT_URL}"]`)?.dispatchEvent(new Event("load"));
    await first;

    await expect(loadProviderScript(ctx())).resolves.toBeUndefined();
    expect(document.querySelectorAll(`script[src="${GT_SCRIPT_URL}"]`)).toHaveLength(1);
  });

  it("reports a blocked or failed provider script instead of hanging", async () => {
    const pending = loadProviderScript(ctx());
    document.querySelector<HTMLScriptElement>(`script[src="${GT_SCRIPT_URL}"]`)?.dispatchEvent(new Event("error"));

    await expect(pending).rejects.toThrow(/provider script/i);
  });

  it("rejects when the provider script fires neither load nor error", async () => {
    // A blocked request that never settles used to leave this promise pending
    // forever, which kept the caller's busy lock and left the language control
    // disabled with aria-busy.
    const pending = loadProviderScript({ ...ctx(), scriptTimeoutMs: 20 });

    await expect(pending).rejects.toThrow(/did not load in time/i);
    expect(document.querySelectorAll(`script[src="${GT_SCRIPT_URL}"]`)).toHaveLength(0);
  });

  it("clears its deadline once the script loads, so no late rejection lands", async () => {
    const pending = loadProviderScript({ ...ctx(), scriptTimeoutMs: 20 });
    document.querySelector<HTMLScriptElement>(`script[src="${GT_SCRIPT_URL}"]`)?.dispatchEvent(new Event("load"));
    await expect(pending).resolves.toBeUndefined();

    // Past the deadline the settled promise must stay resolved and the live
    // script must not be removed.
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(document.querySelectorAll(`script[src="${GT_SCRIPT_URL}"]`)).toHaveLength(1);
  });
});

describe("gtranslate runtime: provider control", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    buildHost();
  });

  it("resolves the provider select once the widget renders it", async () => {
    const pending = waitForProviderControl(ctx());
    const host = document.getElementById(TRANSLATE_HOST_ELEMENT_ID) as HTMLElement;
    const select = document.createElement("select");
    select.className = "gt_selector";
    host.appendChild(select);

    await expect(pending).resolves.toBe(select);
    expect(GT_CONTROL_SELECTOR).toBe(`#${TRANSLATE_HOST_ELEMENT_ID} select`);
  });

  it("resolves null when the widget never appears", async () => {
    await expect(waitForProviderControl({ ...ctx(), controlTimeoutMs: 20 })).resolves.toBeNull();
  });

  it("takes the adopted control out of the tab order and the accessibility tree", async () => {
    const host = document.getElementById(TRANSLATE_HOST_ELEMENT_ID) as HTMLElement;
    const select = document.createElement("select");
    host.appendChild(select);

    await waitForProviderControl(ctx());

    // The control is clip-hidden inside the host, so without this a keyboard
    // user would tab onto an invisible, unlabelled English `<select>`.
    expect(select.getAttribute("tabindex")).toBe("-1");
    expect(select.getAttribute("aria-hidden")).toBe("true");
  });

  it("re-tags a control the provider rendered again before driving it", () => {
    const host = document.getElementById(TRANSLATE_HOST_ELEMENT_ID) as HTMLElement;
    const replaced = document.createElement("select");
    replaced.appendChild(document.createElement("option"));
    host.appendChild(replaced);

    expect(applyProviderLanguage(ctx(), GT_TARGET_OPTION)).toBe(true);
    expect(replaced.getAttribute("tabindex")).toBe("-1");
    expect(replaced.getAttribute("aria-hidden")).toBe("true");
  });

  it("drives the provider select and reports whether it could", () => {
    const host = document.getElementById(TRANSLATE_HOST_ELEMENT_ID) as HTMLElement;
    const select = document.createElement("select");
    for (const value of ["", GT_SOURCE_OPTION, GT_TARGET_OPTION]) {
      const option = document.createElement("option");
      option.value = value;
      select.appendChild(option);
    }
    host.appendChild(select);
    const onChange = vi.fn();
    select.addEventListener("change", onChange);

    expect(applyProviderLanguage(ctx(), GT_TARGET_OPTION)).toBe(true);
    expect(select.value).toBe(GT_TARGET_OPTION);
    expect(onChange).toHaveBeenCalledTimes(1);

    host.removeChild(select);
    expect(applyProviderLanguage(ctx(), GT_TARGET_OPTION)).toBe(false);
  });
});

describe("gtranslate runtime: provider runtime readiness", () => {
  afterEach(() => {
    delete providerGlobals.__GT;
    delete providerGlobals.gt_translate_script;
    vi.useRealTimers();
  });

  it("does not wait when the provider runtime was never injected", async () => {
    await expect(waitForProviderRuntime(ctx())).resolves.toBe(true);
  });

  it("waits for a runtime dropdown.js already injected", async () => {
    vi.useFakeTimers();
    providerGlobals.gt_translate_script = document.createElement("script");
    const pending = waitForProviderRuntime(ctx());
    const settled: boolean[] = [];
    void pending.then((value) => settled.push(value));

    await vi.advanceTimersByTimeAsync(50);
    expect(settled).toEqual([]);

    providerGlobals.__GT = { translator: {} };
    await vi.advanceTimersByTimeAsync(50);
    expect(settled).toEqual([true]);
  });

  it("reports the runtime as unavailable when it never evaluates", async () => {
    vi.useFakeTimers();
    providerGlobals.gt_translate_script = document.createElement("script");
    const pending = waitForProviderRuntime({ ...ctx(), controlTimeoutMs: 20 });

    await vi.advanceTimersByTimeAsync(100);
    await expect(pending).resolves.toBe(false);
  });
});

describe("gtranslate runtime: translation confirmation", () => {
  afterEach(() => {
    document.documentElement.lang = "id";
  });

  it("waits for the document itself to switch language before claiming success", async () => {
    document.documentElement.lang = "id";
    const pending = waitForDocumentLanguage(ctx(), "en");
    document.documentElement.lang = "en";

    await expect(pending).resolves.toBe(true);
  });

  it("reports failure when the document language never changes", async () => {
    document.documentElement.lang = "id";

    await expect(waitForDocumentLanguage({ ...ctx(), languageTimeoutMs: 20 }, "en")).resolves.toBe(false);
  });

  it("clears the provider's stored preference on reset", () => {
    const removeItem = vi.spyOn(window.localStorage, "removeItem");

    resetProviderPreference(ctx());

    expect(removeItem).toHaveBeenCalledWith(GT_PREFERENCE_STORAGE_KEY);
  });

  it("re-reads the translated state after a back/forward cache restore", async () => {
    document.documentElement.lang = "en";
    const listener = vi.fn();

    const unsubscribe = subscribeToProviderState(ctx(), listener);
    expect(listener).toHaveBeenLastCalledWith("en");

    document.documentElement.lang = "id";
    dispatchPageShow(true);
    expect(listener).toHaveBeenLastCalledWith("id");

    unsubscribe();
    dispatchPageShow(true);
    await flushMicrotasks();
    const callsAfterUnsubscribe = listener.mock.calls.length;

    document.documentElement.lang = "en";
    dispatchPageShow(true);
    await flushMicrotasks();
    expect(listener).toHaveBeenCalledTimes(callsAfterUnsubscribe);
  });

  it("reports a language the provider takes back after confirming it", async () => {
    document.documentElement.lang = "en";
    const listener = vi.fn();

    const unsubscribe = subscribeToProviderState(ctx(), listener);
    expect(listener).toHaveBeenLastCalledWith("en");

    // The provider owns this attribute and can give the document back; the UI
    // must follow instead of keeping a claim it can no longer show.
    document.documentElement.lang = "id";
    await flushMicrotasks();

    expect(listener).toHaveBeenLastCalledWith("id");
    unsubscribe();
  });
});

describe("gtranslate runtime: hard navigation while translated", () => {
  const ORIGIN = "http://localhost:3000";
  const CURRENT = "http://localhost:3000/";

  beforeEach(() => {
    document.body.innerHTML = "";
    buildHost();
  });

  /**
   * Pure-decision helper. The event is never dispatched: jsdom would follow the
   * link's default action and print "Not implemented: navigation" noise. The
   * real listener path (preventDefault + navigation) is covered by the
   * guard-integration test below.
   */
  function decision(id: string, init: MouseEventInit = {}, currentUrl = CURRENT) {
    const target = document.getElementById(id) as Element;
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
    Object.defineProperty(event, "target", { value: target });
    return { event, href: shouldHardNavigate(event, { origin: ORIGIN, currentUrl }) };
  }

  it("takes over plain same-origin link clicks so the translated document is torn down", () => {
    expect(decision("internal").href).toBe("http://localhost:3000/berita");
  });

  it("leaves modified clicks alone: a new tab must not inherit translated DOM", () => {
    for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      expect(decision("internal", init).href, `click with ${JSON.stringify(init)} must not be intercepted`).toBeNull();
    }
  });

  it("never hijacks new-tab targets, downloads, external links, or non-navigating schemes", () => {
    expect(decision("blank").href).toBeNull();
    expect(decision("download").href).toBeNull();
    expect(decision("external").href).toBeNull();
    expect(decision("mail").href).toBeNull();
    expect(decision("hash").href).toBeNull();
    expect(decision("action").href).toBeNull();
    expect(decision("plain").href).toBeNull();
  });

  it("leaves in-document anchors alone but still takes over real route changes", () => {
    document.getElementById("internal")?.setAttribute("href", "/berita#tabel");
    expect(decision("internal", {}, "http://localhost:3000/berita").href).toBeNull();

    document.getElementById("internal")?.setAttribute("href", "/berita");
    expect(decision("internal").href).toBe("http://localhost:3000/berita");
  });

  it("drives real document navigation through the injected navigator", () => {
    const navigate = vi.fn<NavigateSpy>();
    const uninstall = installHardNavigationGuard(ctx(navigate));
    // Registered after the guard, so it only cancels what the guard leaves
    // alone (jsdom has no real navigation and would print an error otherwise).
    const swallow = (event: Event) => {
      if (!event.defaultPrevented) event.preventDefault();
    };
    document.addEventListener("click", swallow, true);

    clickOn("internal");
    expect(navigate).toHaveBeenCalledWith("http://localhost:3000/berita");
    expect(navigate).toHaveBeenCalledTimes(1);

    clickOn("internal", { metaKey: true });
    expect(navigate).toHaveBeenCalledTimes(1);

    uninstall();
    clickOn("internal");
    expect(navigate).toHaveBeenCalledTimes(1);

    document.removeEventListener("click", swallow, true);
  });
});

describe("gtranslate runtime: one command translates the whole document", () => {
  const originalStorage = window.localStorage;
  let data: Map<string, string>;

  beforeEach(() => {
    document.head.innerHTML = "";
    document.body.innerHTML = "";
    buildHost();
    document.documentElement.lang = "id";
    delete (window as { gtranslateSettings?: unknown }).gtranslateSettings;

    data = new Map();
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
        clear: () => data.clear(),
      },
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "localStorage", { value: originalStorage, configurable: true });
  });

  /** The provider's control, as its own script renders it inside our host. */
  function renderProviderControl(onChange?: (control: HTMLSelectElement) => void): HTMLSelectElement {
    const control = document.createElement("select");
    for (const value of ["", GT_SOURCE_OPTION, GT_TARGET_OPTION]) {
      const option = document.createElement("option");
      option.value = value;
      control.appendChild(option);
    }
    if (onChange) control.addEventListener("change", () => onChange(control));
    document.getElementById(TRANSLATE_HOST_ELEMENT_ID)?.appendChild(control);
    return control;
  }

  function providerScript(): HTMLScriptElement {
    const script = document.querySelector<HTMLScriptElement>(`script[src="${GT_SCRIPT_URL}"]`);
    if (!script) throw new Error("provider script was not injected");
    return script;
  }

  it("tells the provider which language to apply before its script runs", () => {
    // Verified against the live widget: with this key in place the provider
    // applies the language itself while its script loads, so the documented
    // cross-page persistence path *is* the provider's own preference.
    rememberProviderLanguage(ctx(), "en");

    expect(data.get(GT_PREFERENCE_STORAGE_KEY)).toBe(
      JSON.stringify({ srcLang: GT_SOURCE_LANGUAGE, tgtLang: GT_TARGET_LANGUAGE }),
    );
  });

  it("forgets the provider preference when the visitor returns to Indonesian", () => {
    data.set(GT_PREFERENCE_STORAGE_KEY, JSON.stringify({ srcLang: "id", tgtLang: "en" }));

    rememberProviderLanguage(ctx(), "id");

    expect(data.has(GT_PREFERENCE_STORAGE_KEY)).toBe(false);
  });

  it("does nothing at all when the document is already in Indonesian", async () => {
    await expect(translateDocument(ctx(), "id")).resolves.toBe(true);

    expect(document.querySelector(`script[src="${GT_SCRIPT_URL}"]`)).toBeNull();
    expect(data.has(GT_PREFERENCE_STORAGE_KEY)).toBe(false);
  });

  it("accepts the translation the provider applied by itself, without a change event", async () => {
    const promise = translateDocument(ctx(), "en");

    expect(data.get(GT_PREFERENCE_STORAGE_KEY)).toBe(
      JSON.stringify({ srcLang: GT_SOURCE_LANGUAGE, tgtLang: GT_TARGET_LANGUAGE }),
    );
    providerScript().dispatchEvent(new Event("load"));
    const control = renderProviderControl();
    const changes = vi.fn();
    control.addEventListener("change", changes);
    document.documentElement.lang = "en";

    await expect(promise).resolves.toBe(true);
    expect(changes).not.toHaveBeenCalled();
  });

  it("drives the provider's own option when the provider did not apply the preference", async () => {
    const promise = translateDocument(ctx(), "en");

    providerScript().dispatchEvent(new Event("load"));
    // The provider's lib answers the change by switching the document language.
    renderProviderControl((control) => {
      control.dataset.driven = "1";
      document.documentElement.lang = "en";
    });

    await expect(promise).resolves.toBe(true);
    expect(document.querySelector<HTMLSelectElement>(GT_CONTROL_SELECTOR)?.dataset.driven).toBe("1");
    expect(document.querySelector<HTMLSelectElement>(GT_CONTROL_SELECTOR)?.value).toBe(GT_TARGET_OPTION);
  });

  it("returns the document to Indonesian through the provider's own option", async () => {
    document.documentElement.lang = "en";
    data.set(GT_PREFERENCE_STORAGE_KEY, JSON.stringify({ srcLang: "id", tgtLang: "en" }));

    const promise = translateDocument(ctx(), "id");

    providerScript().dispatchEvent(new Event("load"));
    renderProviderControl(() => {
      document.documentElement.lang = "id";
    });

    await expect(promise).resolves.toBe(true);
    expect(data.has(GT_PREFERENCE_STORAGE_KEY)).toBe(false);
  });

  it("reports an unloadable provider instead of claiming a translation", async () => {
    const promise = translateDocument(ctx(), "en");

    providerScript().dispatchEvent(new Event("error"));

    await expect(promise).resolves.toBe(false);
    expect(document.documentElement.lang).toBe("id");
  });

  it("reports a provider that never renders its control", async () => {
    const promise = translateDocument(ctx(), "en");

    providerScript().dispatchEvent(new Event("load"));

    await expect(promise).resolves.toBe(false);
  });

  it("waits for the provider runtime before driving its control", async () => {
    vi.useFakeTimers();
    try {
      const promise = translateDocument(ctx(), "en");
      providerScript().dispatchEvent(new Event("load"));

      // dropdown.js injects lib.min.js the moment it sees a non-default
      // language; `__GT` does not exist until that script evaluates.
      providerGlobals.gt_translate_script = document.createElement("script");
      const control = renderProviderControl();
      const changes = vi.fn();
      control.addEventListener("change", changes);

      await vi.advanceTimersByTimeAsync(60);
      // Driving the control here is the reported
      // `ReferenceError: __GT is not defined` from dropdown.js.
      expect(changes).not.toHaveBeenCalled();

      providerGlobals.__GT = { translator: {} };
      await vi.advanceTimersByTimeAsync(60);
      expect(changes).toHaveBeenCalledTimes(1);
      expect(control.value).toBe(GT_TARGET_OPTION);

      document.documentElement.lang = "en";
      await vi.advanceTimersByTimeAsync(20);
      await expect(promise).resolves.toBe(true);
    } finally {
      delete providerGlobals.__GT;
      delete providerGlobals.gt_translate_script;
      vi.useRealTimers();
    }
  });

  it("leaves the document untouched when the runtime never evaluates", async () => {
    vi.useFakeTimers();
    try {
      providerGlobals.gt_translate_script = document.createElement("script");
      const promise = translateDocument({ ...ctx(), controlTimeoutMs: 20, languageTimeoutMs: 20 }, "en");
      providerScript().dispatchEvent(new Event("load"));
      const control = renderProviderControl();
      const changes = vi.fn();
      control.addEventListener("change", changes);

      await vi.advanceTimersByTimeAsync(200);

      await expect(promise).resolves.toBe(false);
      expect(changes).not.toHaveBeenCalled();
    } finally {
      delete providerGlobals.gt_translate_script;
      vi.useRealTimers();
    }
  });

  it("reports a document that never actually switched language", async () => {
    const promise = translateDocument(ctx(), "en");

    providerScript().dispatchEvent(new Event("load"));
    renderProviderControl();

    await expect(promise).resolves.toBe(false);
  });
});
