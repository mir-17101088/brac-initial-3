export type { Lang } from '../lib/format/index.ts';
export {
  applyHtmlLang,
  DEFAULT_LANG,
  getLang,
  isLang,
  LANG_STORAGE_KEY,
  langAttr,
  subscribeLang,
  useLang,
} from './lang.ts';
export {
  defineStrings,
  initLang,
  loadStrings,
  setLang,
  toggleLang,
  type Dict,
  type EnDict,
  type Translator,
  type VarsArg,
} from './strings.ts';
export { resolveLText, useLText, type LText, type ResolvedText } from './ltext.ts';
