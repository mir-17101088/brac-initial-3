import { cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Can, PermissionsRoot, RequireCapability, useCan, useGrants } from './react.tsx';

afterEach(cleanup);

const REVIEWER = { capabilities: ['content.read', 'review.read:82', 'review.decide:82'] };

const withMe =
  (me: { capabilities: string[] } | null) =>
  ({ children }: { children: ReactNode }) => <PermissionsRoot me={me}>{children}</PermissionsRoot>;

describe('PermissionsRoot and hooks', () => {
  it('without a root or /me: no grants', () => {
    expect(renderHook(() => useGrants()).result.current.size).toBe(0);
    const { result } = renderHook(() => useCan(), { wrapper: withMe(null) });
    expect(result.current('content.read')).toBe(false);
  });

  it('useCan checks the /me capabilities', () => {
    const { result } = renderHook(() => useCan(), { wrapper: withMe(REVIEWER) });
    expect(result.current('content.read')).toBe(true);
    expect(result.current('review.decide', { districtId: '82' })).toBe(true);
    expect(result.current('review.decide', { districtId: '26' })).toBe(false);
  });

  it('keeps the same grants while the capabilities array is the same', () => {
    const { result, rerender } = renderHook(() => useGrants(), { wrapper: withMe(REVIEWER) });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});

describe('<Can>', () => {
  const ui = (node: ReactNode) => render(<PermissionsRoot me={REVIEWER}>{node}</PermissionsRoot>);

  it('renders children when allowed', () => {
    ui(
      <Can do="review.read" districtId="82">
        <a href="/review">Review</a>
      </Can>,
    );
    expect(screen.getByRole('link', { name: 'Review' })).toBeTruthy();
  });

  it('renders the fallback (or nothing) when not allowed', () => {
    ui(
      <>
        <Can do="review.read" districtId="26" fallback={<p>locked</p>}>
          <a href="/review/26">Review 26</a>
        </Can>
        <Can do="submission.create">
          <a href="/share">Share</a>
        </Can>
      </>,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('locked')).toBeTruthy();
  });
});

describe('<RequireCapability>', () => {
  const page = (me: { capabilities: string[] } | null, slug: string) =>
    render(
      <PermissionsRoot me={me}>
        <RequireCapability
          handle={{ requires: 'review.read', scopeParam: 'slug' }}
          params={{ slug }}
          resolveDistrict={(v) => ({ rajbari: '82', dhaka: '26' })[v] ?? null}
          forbidden={<h1>403</h1>}
        >
          <h1>Review queue</h1>
        </RequireCapability>
      </PermissionsRoot>,
    );

  it('renders the route when allowed', () => {
    page(REVIEWER, 'rajbari');
    expect(screen.getByRole('heading').textContent).toBe('Review queue');
  });

  it('renders the 403 page for another district or no /me', () => {
    page(REVIEWER, 'dhaka');
    expect(screen.getByRole('heading').textContent).toBe('403');
  });

  it('renders the 403 page while /me is unknown', () => {
    page(null, 'rajbari');
    expect(screen.getByRole('heading').textContent).toBe('403');
  });

  it('no handle: open', () => {
    render(
      <RequireCapability handle={undefined} forbidden={<h1>403</h1>}>
        <h1>Home</h1>
      </RequireCapability>,
    );
    expect(screen.getByRole('heading').textContent).toBe('Home');
  });
});
