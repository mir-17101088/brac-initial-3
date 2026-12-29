interface ImportMetaEnv {
  /** The API base, as in the app. */
  readonly VITE_API_BASE_URL?: string;
  /** "0": the build carries a worker that removes itself and everything it stored. */
  readonly VITE_OFFLINE?: string;
}
