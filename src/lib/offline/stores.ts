// What the service worker (src/sw) keeps on the phone, and how a page and the worker talk.

/** Files of one build of the app; the fingerprint of that build follows. */
export const APP = 'bd-app-';
/** Answers that are the same for everybody. Raise the number when their shape changes. */
export const CONTENT = 'bd-content-1';
export const PHOTOS = 'bd-photos-1';

export type ToWorker =
  /** A waiting worker becomes the one in charge. */
  | { type: 'take-over' }
  /** Is the page that asks from your build? `entry` is its main script; the answer comes on the port. */
  | { type: 'same'; entry: string }
  /** What this visit has loaded, so that it can be stored without a second download. */
  | { type: 'seen'; urls: string[] }
  /** Every other file of the build. */
  | { type: 'rest' }
  /** Somebody signed out: answers still on their way are not stored either. */
  | { type: 'forget' };

export type FromWorker =
  /** An answer came from the phone, because the line gave none in time. */
  | { type: 'stored' }
  /** The line was slow and has now brought something newer than what the phone had. */
  | { type: 'newer' };
