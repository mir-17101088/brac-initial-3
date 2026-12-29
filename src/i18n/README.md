t(), dictionary merge, language store, lang helpers, LText resolver. Owner: F6.

A feature registers its own strings (ARCHITECTURE §7):

```ts
// features/districts/strings.bn.ts
export const bn = { 'hero.branchCount': '{n}টি শাখা' } as const;
// features/districts/strings.en.ts
import type { EnDict } from '../../i18n/index.ts';
import type { bn } from './strings.bn.ts';
export const en: EnDict<typeof bn> = { 'hero.branchCount': '{n} branches' };
// features/districts/strings.ts
import { defineStrings } from '../../i18n/index.ts';
import { bn } from './strings.bn.ts';
export const t = defineStrings('district', bn, () => import('./strings.en.ts').then((m) => m.en));
```

Components call `useLang()` (or `useLText(lt)`) so they re-render on a switch. F9 awaits
`initLang()` before the first render; the LanguageToggle calls `setLang`/`toggleLang`.
