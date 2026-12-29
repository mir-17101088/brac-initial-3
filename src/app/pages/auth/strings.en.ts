import type { EnDict } from '../../../i18n/index.ts';
import type { bn } from './strings.bn.ts';

export const en: EnDict<typeof bn> = {
  'signin.title': 'Sign in',
  'signin.sso': 'Sign in with your BRAC account',
  'signin.mockHeading': 'Demo: pick a user',
  'callback.working': 'Signing in…',
  'error.unavailable': 'Sign-in is not available right now',
  'error.unavailableBody': 'Please try again in a little while.',
  'error.retry': 'Try again',
  'error.noAccess': 'This account has no access to the directory',
  'error.noAccessBody': 'Ask your district coordinator for access.',
  'expired.title': 'Your session has ended',
  'expired.action': 'Sign in again',
};
