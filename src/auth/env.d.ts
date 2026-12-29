// Public build env read by src/auth. All optional; what they do: docs/ACCOUNTS.md.
interface ImportMetaEnv {
  /** "1": looking around without an account. */
  readonly VITE_GUEST?: string;
  /** "1", with the password adapter: also show BRAC's single sign-on. */
  readonly VITE_AUTH_SSO?: string;
  /** oidc (default) | cookie | password | mock */
  readonly VITE_AUTH_ADAPTER?: string;
  readonly VITE_OIDC_ISSUER?: string;
  /** Public PKCE client id (no secret). */
  readonly VITE_OIDC_CLIENT_ID?: string;
  /** Cookie adapter: the non-HttpOnly CSRF cookie's name. Default XSRF-TOKEN. */
  readonly VITE_AUTH_CSRF_COOKIE?: string;
}
