import { act, render, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resolveLText, type LText } from './ltext.ts';

describe('resolveLText', () => {
  const both: LText = { bn: 'রাজবাড়ী', en: 'Rajbari' };

  test('the UI language when present, with no lang mark', () => {
    expect(resolveLText(both, 'bn')).toEqual({ text: 'রাজবাড়ী', lang: undefined });
    expect(resolveLText(both, 'en')).toEqual({ text: 'Rajbari', lang: undefined });
  });

  test.each([null, '', '   '])('English %j missing: Bangla, marked lang="bn" (D15)', (en) => {
    expect(resolveLText({ bn: 'রাজবাড়ী', en }, 'en')).toEqual({ text: 'রাজবাড়ী', lang: 'bn' });
  });

  test('Bangla blank in the Bangla UI: English, marked lang="en"', () => {
    expect(resolveLText({ bn: '', en: 'Rajbari' }, 'bn')).toEqual({ text: 'Rajbari', lang: 'en' });
  });

  test('nothing to show renders empty', () => {
    expect(resolveLText({ bn: '', en: null }, 'en')).toEqual({ text: '', lang: undefined });
    expect(resolveLText(null, 'bn')).toEqual({ text: '', lang: undefined });
    expect(resolveLText(undefined, 'en')).toEqual({ text: '', lang: undefined });
  });

  test('the mark spreads straight onto an element', () => {
    const r = resolveLText({ bn: 'রাজবাড়ী', en: null }, 'en');
    const { container } = render(createElement('p', { lang: r.lang }, r.text));
    expect(container.innerHTML).toBe('<p lang="bn">রাজবাড়ী</p>');
    const ok = resolveLText(both, 'en');
    expect(render(createElement('p', { lang: ok.lang }, ok.text)).container.innerHTML).toBe(
      '<p>Rajbari</p>',
    );
  });
});

describe('useLText', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  test('follows the language store', async () => {
    const i18n = await import('./index.ts');
    const lt: LText = { bn: 'সংক্ষেপে জেলার কথা', en: null };
    const { result } = renderHook(() => i18n.useLText(lt));
    expect(result.current).toEqual({ text: 'সংক্ষেপে জেলার কথা', lang: undefined });
    await act(() => i18n.setLang('en'));
    expect(result.current).toEqual({ text: 'সংক্ষেপে জেলার কথা', lang: 'bn' });
  });
});
