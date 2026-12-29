import { describe, expect, it } from 'vitest';
import { isBasic, kindOf, type Here } from './where.ts';

const APP = 'https://app.example';
const here: Here = {
  home: new URL(`${APP}/`),
  api: new URL(`${APP}/api/v1`),
  files: new Set(['/index.html', '/assets/MapPage-7f0-ts3w.js', '/geo/travel.json']),
};
const ask = (path: string, more: { method?: string; navigate?: boolean } = {}, at = here) =>
  kindOf({ method: 'GET', navigate: false, ...more, url: new URL(path, APP) }, at);

describe('what the worker answers', () => {
  it('opens every page of the app', () => {
    for (const path of ['/', '/d/rajbari', '/d/rajbari/u/pangsha', '/o/4012', '/me', '/account'])
      expect(ask(path, { navigate: true }), path).toBe('page');
  });

  it('leaves the sign-in of the server and single files to the browser', () => {
    for (const path of ['/auth/login?return_to=x', '/auth/logout', '/auth/callback?code=1'])
      expect(ask(path, { navigate: true }), path).toBeNull();
    expect(ask('/api/v1/atlas', { navigate: true })).toBeNull();
    expect(ask('/photos/hero_82.webp', { navigate: true })).toBeNull();
  });

  it('knows the files of its own build, not those of another', () => {
    expect(ask('/assets/MapPage-7f0-ts3w.js')).toBe('file');
    expect(ask('/geo/travel.json')).toBe('file');
    expect(ask('/assets/MapPage-AAAAAAAA.js')).toBeNull();
  });

  it('may store what is the same for everybody', () => {
    for (const path of [
      'atlas',
      'admin-areas',
      'service-points/map',
      'service-points/4012',
      'districts/82/guide',
      'districts/82/service-points',
      'geo/districts/82',
    ])
      expect(ask(`/api/v1/${path}`), path).toBe('content');
    expect(ask('/places/01.json')).toBe('content');
    expect(ask('/photos/hero_82-600.webp')).toBe('photo');
  });

  it('never stores what belongs to one person, a game, a search or an upload', () => {
    for (const path of [
      'me',
      'me/footprint',
      'me/corrections',
      'me/stories',
      'account/profile',
      'account/session',
      'account/options',
      'auth/session',
      'uploads',
      'uploads/7',
      'uploads/7/content',
      'submissions',
      'stories?district_id=82',
      'review/queue',
      'game/today',
      'game/board',
      'service-points/search',
      'service-points/search?q=rajbari',
      'districts/82/visitors',
      'districts',
      'something-new',
    ])
      expect(ask(`/api/v1/${path}`), path).toBeNull();
    expect(ask('/photos/visit.webp?signature=abc')).toBeNull();
    expect(ask('/mock-media/uploads/7.webp')).toBeNull();
    expect(ask('https://elsewhere.example/photos/a.webp')).toBeNull();
  });

  it('never touches a write, whatever the address', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'])
      expect(ask('/api/v1/atlas', { method }), method).toBeNull();
  });

  it('follows an API at another address and an app in a folder', () => {
    const apart: Here = {
      home: new URL(`${APP}/directory/`),
      api: new URL('https://api.example/v2'),
      files: new Set(['/directory/assets/a-12345678.js']),
    };
    expect(ask('https://api.example/v2/atlas', {}, apart)).toBe('content');
    expect(ask('https://api.example/v2/me', {}, apart)).toBeNull();
    expect(ask('/api/v1/atlas', {}, apart)).toBeNull();
    expect(ask('/directory/d/rajbari', { navigate: true }, apart)).toBe('page');
    expect(ask('/other', { navigate: true }, apart)).toBeNull();
    expect(ask('/directory/assets/a-12345678.js', {}, apart)).toBe('file');
  });

  it('keeps what every page needs', () => {
    expect(isBasic(`${APP}/api/v1/atlas`)).toBe(true);
    expect(isBasic(`${APP}/api/v1/service-points/map`)).toBe(true);
    expect(isBasic(`${APP}/api/v1/service-points/4012`)).toBe(false);
    expect(isBasic(`${APP}/api/v1/districts/82/guide`)).toBe(false);
  });
});
