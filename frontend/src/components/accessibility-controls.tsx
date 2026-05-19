"use client";

import { Accessibility, Pause, Play, RotateCcw, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AccessibilityView, TextToSpeechView } from "@/lib/cms-types";

type AccessibilityControlsProps = {
  defaults?: Record<string, string>;
  accessibility?: AccessibilityView;
  textToSpeech?: TextToSpeechView;
};

const DEFAULT_ACCESSIBILITY: AccessibilityView = {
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
};

const DEFAULT_TTS: TextToSpeechView = {
  enabled: false,
  provider: "browser",
  voice: "",
  rate: 1,
  pitch: 1,
  hoverEnabled: false,
  hoverDelayMs: 700,
  selectionEnabled: true,
  maxChars: 300,
  ignoreSelectors: [".accessibility-widget", "input", "textarea", "select", "button", "[data-no-tts]"],
};

function getInitialValue(key: string, fallback: string) {
  if (typeof window === "undefined") {
    return fallback;
  }

  return window.localStorage.getItem(key) ?? fallback;
}

function normalizeText(text: string, maxChars: number) {
  const normalized = text.replace(/\s+/g, " ").trim();

  return normalized.length > maxChars ? `${normalized.slice(0, maxChars).trim()}…` : normalized;
}

function isIgnoredElement(element: Element | null, selectors: string[]) {
  if (!element) return true;

  return selectors.some((selector) => {
    try {
      return element.closest(selector) !== null;
    } catch {
      return false;
    }
  });
}

function findReadableElement(target: EventTarget | null, selectors: string[]) {
  if (!(target instanceof Element) || isIgnoredElement(target, selectors)) return null;

  return target.closest("a, button, p, li, h1, h2, h3, h4, h5, h6, span, td, th, figcaption, article, section");
}

export function AccessibilityControls({ defaults, accessibility, textToSpeech }: AccessibilityControlsProps) {
  const effectiveAccessibility = accessibility ?? DEFAULT_ACCESSIBILITY;
  const effectiveTts = textToSpeech ?? DEFAULT_TTS;
  const defaultFontScale = String(effectiveAccessibility.defaultFontScale ?? defaults?.fontScale ?? "1");
  const defaultContrast = effectiveAccessibility.defaultContrast ?? defaults?.contrast ?? "normal";
  const widgetRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [fontScale, setFontScale] = useState(() => getInitialValue("pn-font-scale", defaultFontScale));
  const [contrast, setContrast] = useState(() => getInitialValue("pn-contrast", defaultContrast));
  const [motion, setMotion] = useState(() => getInitialValue("pn-motion", effectiveAccessibility.defaultMotion));
  const [skipLinkEnabled, setSkipLinkEnabled] = useState(() => getInitialValue("pn-skip-link", String(effectiveAccessibility.features.skipLinks)) === "true");
  const [readingGuideEnabled, setReadingGuideEnabled] = useState(() => getInitialValue("pn-reading-guide", "false") === "true");
  const [focusModeEnabled, setFocusModeEnabled] = useState(() => getInitialValue("pn-focus-mode", "false") === "true");
  const [dyslexiaFontEnabled, setDyslexiaFontEnabled] = useState(() => getInitialValue("pn-dyslexia-font", "false") === "true");
  const [ttsEnabled, setTtsEnabled] = useState(() => getInitialValue("pn-tts-enabled", effectiveTts.enabled ? "true" : "false") === "true");
  const [hoverEnabled, setHoverEnabled] = useState(() => getInitialValue("pn-tts-hover", effectiveTts.hoverEnabled ? "true" : "false") === "true");
  const [selectionEnabled, setSelectionEnabled] = useState(() => getInitialValue("pn-tts-selection", effectiveTts.selectionEnabled ? "true" : "false") === "true");
  const [rate, setRate] = useState(() => getInitialValue("pn-tts-rate", String(effectiveTts.rate)));
  const [selectedText, setSelectedText] = useState("");
  const [status, setStatus] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [readingGuideY, setReadingGuideY] = useState(0);

  const ignoreSelectors = useMemo(
    () => Array.from(new Set([...DEFAULT_TTS.ignoreSelectors, ...(effectiveTts.ignoreSelectors ?? [])])),
    [effectiveTts.ignoreSelectors],
  );

  const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

  const stopSpeech = useCallback(() => {
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    setStatus("Pembacaan dihentikan.");
  }, [speechSupported]);

  const speak = useCallback((text: string) => {
    const spoken = normalizeText(text, effectiveTts.maxChars);
    if (!ttsEnabled || !speechSupported || spoken.length === 0) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = "id-ID";
    utterance.rate = Number(rate) || effectiveTts.rate;
    utterance.pitch = effectiveTts.pitch;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    setStatus(`Membaca: ${spoken}`);
    window.speechSynthesis.speak(utterance);
  }, [effectiveTts.maxChars, effectiveTts.pitch, effectiveTts.rate, rate, speechSupported, ttsEnabled]);

  useEffect(() => {
    document.documentElement.style.setProperty("--user-font-scale", fontScale);
    document.body.dataset.contrast = contrast;
    document.body.dataset.motion = motion;
    document.body.dataset.skipLink = String(skipLinkEnabled);
    document.body.dataset.readingGuide = String(readingGuideEnabled);
    document.body.dataset.focusMode = String(focusModeEnabled);
    document.body.dataset.dyslexiaFont = String(dyslexiaFontEnabled);
    window.localStorage.setItem("pn-font-scale", fontScale);
    window.localStorage.setItem("pn-contrast", contrast);
    window.localStorage.setItem("pn-motion", motion);
    window.localStorage.setItem("pn-skip-link", String(skipLinkEnabled));
    window.localStorage.setItem("pn-reading-guide", String(readingGuideEnabled));
    window.localStorage.setItem("pn-focus-mode", String(focusModeEnabled));
    window.localStorage.setItem("pn-dyslexia-font", String(dyslexiaFontEnabled));
    window.localStorage.setItem("pn-tts-enabled", String(ttsEnabled));
    window.localStorage.setItem("pn-tts-hover", String(hoverEnabled));
    window.localStorage.setItem("pn-tts-selection", String(selectionEnabled));
    window.localStorage.setItem("pn-tts-rate", rate);
  }, [contrast, dyslexiaFontEnabled, focusModeEnabled, fontScale, hoverEnabled, motion, rate, readingGuideEnabled, selectionEnabled, skipLinkEnabled, ttsEnabled]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        stopSpeech();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!widgetRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, stopSpeech]);

  useEffect(() => {
    if (!readingGuideEnabled) return;

    const handlePointerMove = (event: PointerEvent) => setReadingGuideY(event.clientY);

    window.addEventListener("pointermove", handlePointerMove);

    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, [readingGuideEnabled]);

  useEffect(() => {
    if (!ttsEnabled || !hoverEnabled || !effectiveTts.enabled) return;

    const clearHoverTimer = () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };

    const handlePointerOver = (event: PointerEvent) => {
      clearHoverTimer();
      if (window.getSelection()?.toString()) return;
      const element = findReadableElement(event.target, ignoreSelectors);
      const text = element?.textContent ?? "";
      if (!element || normalizeText(text, effectiveTts.maxChars).length < 3) return;
      hoverTimerRef.current = window.setTimeout(() => speak(text), effectiveTts.hoverDelayMs);
    };

    const handlePointerOut = () => clearHoverTimer();

    document.addEventListener("pointerover", handlePointerOver);
    document.addEventListener("pointerout", handlePointerOut);

    return () => {
      clearHoverTimer();
      document.removeEventListener("pointerover", handlePointerOver);
      document.removeEventListener("pointerout", handlePointerOut);
    };
  }, [effectiveTts.enabled, effectiveTts.hoverDelayMs, effectiveTts.maxChars, hoverEnabled, ignoreSelectors, speak, ttsEnabled]);

  useEffect(() => {
    if (!ttsEnabled || !selectionEnabled || !effectiveTts.enabled) return;

    const handleSelection = () => {
      const selection = window.getSelection();
      const text = selection?.toString() ?? "";
      if (!selection || text.trim().length < 2 || selection.rangeCount === 0) {
        setSelectedText("");
        return;
      }
      const container = selection.getRangeAt(0).commonAncestorContainer;
      const element = container.nodeType === Node.ELEMENT_NODE ? container as Element : container.parentElement;
      if (element && isIgnoredElement(element, ignoreSelectors)) return;
      setSelectedText(normalizeText(text, effectiveTts.maxChars));
    };

    document.addEventListener("selectionchange", handleSelection);
    document.addEventListener("mouseup", handleSelection);
    document.addEventListener("keyup", handleSelection);

    return () => {
      document.removeEventListener("selectionchange", handleSelection);
      document.removeEventListener("mouseup", handleSelection);
      document.removeEventListener("keyup", handleSelection);
    };
  }, [effectiveTts.enabled, effectiveTts.maxChars, ignoreSelectors, selectionEnabled, ttsEnabled]);

  if (!effectiveAccessibility.enabled) return null;

  const reset = () => {
    setFontScale(defaultFontScale);
    setContrast(defaultContrast);
    setMotion(effectiveAccessibility.defaultMotion);
    setSkipLinkEnabled(effectiveAccessibility.features.skipLinks);
    setReadingGuideEnabled(false);
    setFocusModeEnabled(false);
    setDyslexiaFontEnabled(false);
    setTtsEnabled(effectiveTts.enabled);
    setHoverEnabled(effectiveTts.hoverEnabled);
    setSelectionEnabled(effectiveTts.selectionEnabled);
    setRate(String(effectiveTts.rate));
    stopSpeech();
  };

  return (
    <div className="accessibility-widget" ref={widgetRef} data-no-tts="true">
      {readingGuideEnabled ? (
        <div
          className="accessibility-reading-guide"
          data-testid="accessibility-reading-guide"
          aria-hidden="true"
          style={{ transform: `translateY(${readingGuideY}px)` }}
        />
      ) : null}
      {selectedText && ttsEnabled && selectionEnabled ? (
        <button type="button" className="accessibility-widget__selection" onClick={() => speak(selectedText)}>
          <Volume2 size={16} aria-hidden="true" />
          Dengarkan pilihan
        </button>
      ) : null}

      <button
        type="button"
        className="accessibility-widget__trigger"
        aria-label="Buka pengaturan aksesibilitas"
        aria-expanded={open}
        aria-controls="accessibility-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <Accessibility size={20} aria-hidden="true" />
        <span>Aksesibilitas</span>
      </button>

      {open ? (
        <section id="accessibility-panel" className="accessibility-widget__panel" aria-labelledby="accessibility-panel-title">
          <div className="accessibility-widget__header">
            <div>
              <p className="accessibility-widget__eyebrow">Preferensi tampilan</p>
              <h2 id="accessibility-panel-title">Pengaturan aksesibilitas</h2>
            </div>
            <button type="button" className="accessibility-widget__icon-button" aria-label="Tutup pengaturan aksesibilitas" onClick={() => setOpen(false)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="accessibility-widget__field">
            <label htmlFor="accessibility-font-scale">Ukuran teks</label>
            <select id="accessibility-font-scale" value={fontScale} onChange={(event) => setFontScale(event.target.value)}>
              <option value="1">Normal</option>
              <option value="1.1">Besar</option>
              <option value="1.2">Sangat besar</option>
              <option value="1.35">Ekstra besar</option>
            </select>
          </div>

          <div className="accessibility-widget__field">
            <label htmlFor="accessibility-contrast">Kontras</label>
            <select id="accessibility-contrast" value={contrast} onChange={(event) => setContrast(event.target.value)}>
              <option value="normal">Normal</option>
              <option value="high">Tinggi</option>
              <option value="dark">Gelap</option>
              <option value="yellow_black">Kuning hitam</option>
            </select>
          </div>

          <div className="accessibility-widget__field">
            <label htmlFor="accessibility-motion">Animasi</label>
            <select id="accessibility-motion" value={motion} onChange={(event) => setMotion(event.target.value)}>
              <option value="system">Ikuti perangkat</option>
              <option value="reduce">Kurangi animasi</option>
            </select>
          </div>

          <div className="accessibility-widget__features" aria-label="Fitur aksesibilitas halaman">
            {effectiveAccessibility.features.skipLinks ? (
              <label className="accessibility-widget__check" htmlFor="accessibility-skip-link">
                <input id="accessibility-skip-link" type="checkbox" checked={skipLinkEnabled} onChange={(event) => setSkipLinkEnabled(event.target.checked)} />
                Tampilkan skip link
              </label>
            ) : null}
            {effectiveAccessibility.features.readingGuide ? (
              <label className="accessibility-widget__check" htmlFor="accessibility-reading-guide">
                <input id="accessibility-reading-guide" type="checkbox" checked={readingGuideEnabled} onChange={(event) => setReadingGuideEnabled(event.target.checked)} />
                Panduan baca
              </label>
            ) : null}
            {effectiveAccessibility.features.focusMode ? (
              <label className="accessibility-widget__check" htmlFor="accessibility-focus-mode">
                <input id="accessibility-focus-mode" type="checkbox" checked={focusModeEnabled} onChange={(event) => setFocusModeEnabled(event.target.checked)} />
                Mode fokus keyboard
              </label>
            ) : null}
            {effectiveAccessibility.features.dyslexiaFont ? (
              <label className="accessibility-widget__check" htmlFor="accessibility-dyslexia-font">
                <input id="accessibility-dyslexia-font" type="checkbox" checked={dyslexiaFontEnabled} onChange={(event) => setDyslexiaFontEnabled(event.target.checked)} />
                Font ramah disleksia
              </label>
            ) : null}
          </div>

          {effectiveTts.enabled ? (
            <div className="accessibility-widget__tts" aria-label="Pengaturan text to speech">
              <label className="accessibility-widget__check" htmlFor="tts-enabled">
                <input id="tts-enabled" type="checkbox" checked={ttsEnabled} onChange={(event) => setTtsEnabled(event.target.checked)} />
                Baca teks dengan suara
              </label>
              <label className="accessibility-widget__check" htmlFor="tts-hover">
                <input id="tts-hover" type="checkbox" checked={hoverEnabled} disabled={!ttsEnabled} onChange={(event) => setHoverEnabled(event.target.checked)} />
                Baca saat kursor berhenti di teks
              </label>
              <label className="accessibility-widget__check" htmlFor="tts-selection">
                <input id="tts-selection" type="checkbox" checked={selectionEnabled} disabled={!ttsEnabled} onChange={(event) => setSelectionEnabled(event.target.checked)} />
                Baca teks yang dipilih
              </label>
              <div className="accessibility-widget__field">
                <label htmlFor="tts-rate">Kecepatan suara</label>
                <select id="tts-rate" value={rate} disabled={!ttsEnabled} onChange={(event) => setRate(event.target.value)}>
                  <option value="0.8">Lambat</option>
                  <option value="1">Normal</option>
                  <option value="1.15">Cepat</option>
                </select>
              </div>
              {!speechSupported ? <p className="accessibility-widget__note">Browser ini belum mendukung pembaca suara.</p> : null}
              {speaking ? (
                <button type="button" className="accessibility-widget__reset" onClick={stopSpeech}>
                  <Pause size={16} aria-hidden="true" />
                  Stop suara
                </button>
              ) : (
                <button type="button" className="accessibility-widget__reset" disabled={!ttsEnabled || !speechSupported} onClick={() => speak("Contoh suara aksesibilitas Pengadilan Negeri Tanah Grogot.")}>
                  <Play size={16} aria-hidden="true" />
                  Tes suara
                </button>
              )}
            </div>
          ) : null}

          <button type="button" className="accessibility-widget__reset" onClick={reset}>
            <RotateCcw size={16} aria-hidden="true" />
            Reset
          </button>
          <p className="sr-only" aria-live="polite">{status}</p>
        </section>
      ) : null}
    </div>
  );
}

