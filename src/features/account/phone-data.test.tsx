import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { keepNote, readNotes } from '../../lib/notes.ts';
import { closeMine, openMine } from '../../lib/storage/mine.ts';
import { keepPhoto, wipePhotos } from '../../lib/storage/photos.ts';
import { PhoneData } from './PhoneData.tsx';

beforeEach(() => {
  closeMine();
  localStorage.clear();
});
afterEach(async () => {
  cleanup();
  await wipePhotos();
});

test('says what is here, asks once more, deletes only what is mine', async () => {
  openMine('anna');
  keepNote('82', 'অন্যজনের');
  closeMine();
  openMine('bela');
  keepNote('82', 'ক');
  keepNote('26', 'খ');
  await keepPhoto('visit-82', new File(['x'], 'a.pdf', { type: 'application/pdf' }));

  render(<PhoneData guest={false} />);
  await screen.findByText('২টি নোট, ১টি ছবি।');
  fireEvent.click(screen.getByRole('button', { name: 'এই ফোন থেকে মুছুন' }));
  expect(Object.keys(readNotes())).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'থাক' }));
  expect(Object.keys(readNotes())).toHaveLength(2);

  fireEvent.click(screen.getByRole('button', { name: 'এই ফোন থেকে মুছুন' }));
  fireEvent.click(screen.getByRole('button', { name: 'মুছে ফেলুন' }));
  await screen.findByText('কিছু রাখা নেই।');
  expect(readNotes()).toEqual({});
  closeMine();
  openMine('anna');
  expect(readNotes()).toEqual({ '82': 'অন্যজনের' });
});
