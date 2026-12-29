// Device preferences other than the language (src/i18n owns that): theme and data saver.
// Owner: F9. The shell syncs both to PATCH /me/prefs; any screen may read or set them.
export {
  getResolvedTheme,
  getThemePref,
  initTheme,
  isThemePref,
  readStoredTheme,
  setTheme,
  subscribeTheme,
  THEME_STORAGE_KEY,
  useResolvedTheme,
  useThemePref,
  type ResolvedTheme,
  type SetThemeOptions,
  type ThemePref,
} from './theme.ts';
export {
  autoLite,
  clearDataSaverOverride,
  getDataSaver,
  initLite,
  LITE_STORAGE_KEY,
  setDataSaver,
  subscribeDataSaver,
  useDataSaver,
} from './lite.ts';
