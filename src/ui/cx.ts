/** Joins class names, dropping falsy parts (CSS-module lookups are `string | undefined`). */
export function cx(...parts: Array<string | false | null | undefined>): string {
  let out = '';
  for (const p of parts) if (p) out = out ? `${out} ${p}` : p;
  return out;
}

/**
 * Chapter fields a control can sit on (DESIGN-SPEC §10.2.5). On teal, magenta and purple
 * the field text is white; on orange and cyan it is black, in both themes (Decision 10).
 * `deep` is the surface-deep band (footer, risk band).
 */
export type FieldKey = 'district' | 'brac' | 'context' | 'visit' | 'you' | 'deep';
