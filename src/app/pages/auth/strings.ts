import { defineStrings } from '../../../i18n/index.ts';
import { bn } from './strings.bn.ts';

export const t = defineStrings('auth', bn, () => import('./strings.en.ts').then((m) => m.en));
