import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PhotoPlace } from './PhotoPlace.tsx';

vi.mock('../../../content/page-photos.json', () => ({
  default: {
    'brac-health': { src: '/photos/h', width: 1200, height: 800, credit: 'ব্র্যাক', sample: false },
  },
}));

afterEach(cleanup);

it('shows nothing where no photo has come', () => {
  expect(render(<PhotoPlace id="brac-wash" />).container.innerHTML).toBe('');
});

it('shows the photo in its own shape, with its credit', () => {
  const { container } = render(<PhotoPlace id="brac-health" />);
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/photos/h-600.webp');
  expect(container.querySelector('figure span')?.getAttribute('style')).toContain('66.6');
  expect(container.textContent).toBe('ছবি: ব্র্যাক');
});
