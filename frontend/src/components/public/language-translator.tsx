"use client";

import { SurfaceCard } from "@/components/public/shared";
import { usePublicTranslation } from "@/components/public/translation/public-translation";
import { TRANSLATION_LANGUAGE_CHOICES, type TranslationLanguage } from "@/lib/gtranslate";

/**
 * The visitor-facing language control: one select, and nothing else.
 *
 * The control is only the visible half of the feature — the runtime, the
 * provider host and the remembered choice live in the public shell
 * (`components/public/translation/public-translation.tsx`). Choosing English
 * here is the visitor's explicit opt-in; nothing third-party is fetched before
 * that happens, on this page or any other.
 *
 * No status, disclaimer or privacy copy is shown: the operator removed it from
 * the card by decision. The control stays honest without it — its value is the
 * language the document is really in (the pending choice only while a change is
 * in flight, and back to Indonesian if the translation cannot be proven), it is
 * `aria-busy` and disabled during that window, and it is not rendered at all
 * where the provider may not run.
 *
 * `notranslate` keeps the provider from rewriting our own control, which also
 * keeps the two language names readable in a translated document.
 */
export function LanguageTranslator() {
  const translation = usePublicTranslation();

  // No runtime (outside the public shell) or a route the provider may not run
  // on: no control, rather than a control that cannot do anything.
  if (!translation?.available) return null;

  const { status, selection, selectLanguage } = translation;
  const busy = status === "loading";

  return (
    <SurfaceCard title="Terjemahan Halaman" compact>
      <div className="pn-translator">
        <select
          className="pn-translator__select notranslate"
          aria-label="Bahasa halaman"
          aria-busy={busy}
          disabled={busy}
          value={selection}
          onChange={(event) => selectLanguage(event.target.value as TranslationLanguage)}
        >
          {TRANSLATION_LANGUAGE_CHOICES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </div>
    </SurfaceCard>
  );
}
