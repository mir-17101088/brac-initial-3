import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { keepBest, readBest } from '../game/best.ts';
import { keepNote, readNotes, useNote } from '../notes.ts';
import { readRecent, remember } from '../recent.ts';
import { closeMine, openMine, readMine, wipeMine, writeMine } from './mine.ts';
import { adoptPhotos, countPhotos, dropPhotos, keepPhoto, photosOf, wipePhotos } from './photos.ts';
import { fitInside } from './shrink.ts';

// jsdom has no IndexedDB, so photos take the way of a browser that refuses it: they stay in memory.
const pdf = (name: string) => new File(['%PDF-'], name, { type: 'application/pdf' });

beforeEach(() => {
  closeMine();
  localStorage.clear();
});
afterEach(async () => {
  await wipePhotos();
});

test('two people on one phone never see each other’s things', () => {
  openMine('anna');
  keepNote('82', 'গোদার বাজার');
  remember({ to: '/d/rajbari', name: 'রাজবাড়ী' });
  keepBest('dash', 9);
  writeMine('bd.draft.story', { '82': { text: 'অর্ধেক' } });

  closeMine();
  expect([readNotes(), readRecent(), readBest(), readMine('bd.draft.story')]).toEqual([
    {},
    [],
    {},
    null,
  ]);

  openMine('bela');
  expect([readNotes(), readRecent(), readBest()]).toEqual([{}, [], {}]);
  keepNote('82', 'আমার নিজের');

  closeMine();
  openMine('anna');
  expect(readNotes()).toEqual({ '82': 'গোদার বাজার' });
  expect(readRecent()).toHaveLength(1);
  expect(readBest()).toEqual({ dash: 9 });
  expect(readMine('bd.draft.story')).toEqual({ '82': { text: 'অর্ধেক' } });
});

test('what somebody did before signing in goes with them, and nothing they had is lost', () => {
  openMine('anna');
  keepNote('82', 'পুরোনো');
  keepBest('dash', 9);
  keepBest('far', 40);
  ['a', 'b', 'c', 'd'].forEach((x) => remember({ to: x, name: x }));
  closeMine();

  keepNote('82', 'নতুন');
  keepNote('26', 'ঢাকা');
  keepBest('dash', 7);
  keepBest('far', 30);
  remember({ to: 'e', name: 'e' });
  remember({ to: 'c', name: 'c' });
  openMine('anna');
  expect(readNotes()).toEqual({ '82': 'পুরোনো\nনতুন', '26': 'ঢাকা' });
  expect(readBest()).toEqual({ dash: 9, far: 30 });
  expect(readRecent().map((r) => r.to)).toEqual(['c', 'e', 'd', 'b']);

  closeMine();
  expect(readNotes()).toEqual({});
  openMine('bela');
  expect(readNotes()).toEqual({});
});

test('deleting takes only the things of the person who asks', () => {
  openMine('anna');
  keepNote('82', 'থাকবে');
  closeMine();
  openMine('bela');
  keepNote('82', 'যাবে');
  wipeMine();
  expect(readNotes()).toEqual({});
  closeMine();
  openMine('anna');
  expect(readNotes()).toEqual({ '82': 'থাকবে' });
});

test('an open page shows the right note as soon as somebody signs in', () => {
  openMine('anna');
  keepNote('82', 'আগের নোট');
  closeMine();
  const { result } = renderHook(() => useNote('82'));
  expect(result.current[0]).toBe('');
  act(() => openMine('anna'));
  expect(result.current[0]).toBe('আগের নোট');
  act(() => result.current[1]('আগের নোট, আরও'));
  expect(result.current[0]).toBe('আগের নোট, আরও');
  act(() => closeMine());
  expect(result.current[0]).toBe('');
});

test('a browser that refuses storage keeps things while the page is open', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError');
  });
  const { result } = renderHook(() => useNote('82'));
  act(() => result.current[1]('লেখা'));
  expect(result.current[0]).toBe('লেখা');
  act(() => result.current[1](''));
  expect(result.current[0]).toBe('');
});

test('something unreadable never stops a sign-in', () => {
  localStorage.setItem('bd.notes', '{nope');
  localStorage.setItem('bd.recent', '{"a":1}');
  localStorage.setItem('bd.recent@anna', '[{"to":"x","name":"x"}]');
  openMine('anna');
  expect(readNotes()).toEqual({});
  expect(readRecent()).toHaveLength(1);
  expect(localStorage.getItem('bd.notes')).toBeNull();
});

test('photos: in the order of adding, moved at sign-in, apart, deletable', async () => {
  await keepPhoto('story-82', pdf('guest.pdf'));
  openMine('anna');
  await adoptPhotos();
  await keepPhoto('story-82', pdf('second.pdf'));
  await keepPhoto('visit-82', pdf('visit.pdf'));
  expect((await photosOf('story-82')).map((p) => p.name)).toEqual(['guest.pdf', 'second.pdf']);
  expect(await countPhotos()).toEqual({ visits: 1, drafts: 2 });

  closeMine();
  expect(await countPhotos()).toEqual({ visits: 0, drafts: 0 });
  openMine('bela');
  expect(await photosOf('story-82')).toEqual([]);
  await wipePhotos();

  closeMine();
  openMine('anna');
  const [first] = await photosOf('story-82');
  await dropPhotos('story-82', [first!.id]);
  expect((await photosOf('story-82')).map((p) => p.name)).toEqual(['second.pdf']);
  await dropPhotos('story-82');
  expect(await countPhotos()).toEqual({ visits: 1, drafts: 0 });
  await wipePhotos();
  expect(await countPhotos()).toEqual({ visits: 0, drafts: 0 });
});

test('a photo fits inside 1600 pixels and is never blown up', () => {
  expect(fitInside(4000, 3000)).toEqual([1600, 1200]);
  expect(fitInside(3000, 4000)).toEqual([1200, 1600]);
  expect(fitInside(640, 480)).toEqual([640, 480]);
  expect(fitInside(9000, 2)).toEqual([1600, 1]);
});
