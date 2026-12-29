import type { Lang } from '../lib/format/index.ts';
import { useLang } from './lang.ts';

/**
 * CMS content text (ARCHITECTURE §3). Structural, so the API's generated type fits. `bn` is
 * null only on names imported from English-only sources (contract LTextPending40, CR-1).
 */
export interface LText {
  bn: string | null;
  en: string | null;
}

export interface ResolvedText {
  text: string;
  /** Set only when the text is not in the UI language (a fallback): spread it as `lang`. */
  lang: Lang | undefined;
}

const present = (s: string | null | undefined): s is string => s != null && s.trim() !== '';

/**
 * Picks the UI language's text. A missing or blank side falls back to the other language
 * and is marked with its `lang` (English mode + `en: null` -> Bangla, `lang="bn"`; D15),
 * so a block is never empty while either side has text.
 */
export function resolveLText(lt: LText | null | undefined, uiLang: Lang): ResolvedText {
  if (!lt) return { text: '', lang: undefined };
  const own = uiLang === 'en' ? lt.en : lt.bn;
  if (present(own)) return { text: own, lang: undefined };
  const other: Lang = uiLang === 'en' ? 'bn' : 'en';
  const alt = other === 'en' ? lt.en : lt.bn;
  return present(alt) ? { text: alt, lang: other } : { text: '', lang: undefined };
}

/** resolveLText in the current UI language, re-rendering on change. */
export function useLText(lt: LText | null | undefined): ResolvedText {
  return resolveLText(lt, useLang());
}
