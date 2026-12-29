/** The places in the bar: `me` only on a computer (phones have it in the header), `find` only on phones. */
export type ShellTab = 'home' | 'map' | 'play' | 'route' | 'find' | 'me';

/** What a route tells the app frame, in its `handle` (features/<x>/routes.ts). */
export interface ShellHandle {
  /** The bar item this page belongs to. */
  tab?: ShellTab;
  /** One of the main screens: the header shows the logo instead of a back arrow. */
  root?: boolean;
  /** Where the back arrow goes when the page was opened directly (default: home). */
  up?: string;
  /** Page title: header, document.title and the announcement after navigation. */
  title?: string;
  /** The page's h1 says something else, such as a count: the header keeps the title beside it. */
  keepTitle?: boolean;
}
