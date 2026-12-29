// BRAC's enterprises on a shelf to move along, each with a cut-out drawing in place of a photo.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { href } from '../../lib/paths/index.ts';
import { ENTERPRISES } from './chapters.ts';
import styles from './Brac.module.css';

const cut = (d: string) => <path className={styles.cut} d={d} />;

/** On an 80 grid, in the manner of ui/kit/People: flat shapes with lines cut out of them. */
const DRAWN: Readonly<Record<string, ReactNode>> = {
  aarong: (
    <>
      <path d="M28 10c4 6 20 6 24 0l16 8 7 24-12 4-3-8v36H20V38l-3 8-12-4 7-24z" />
      {cut('M40 16v20M20 62h40')}
    </>
  ),
  'aarong-dairy': (
    <>
      <path d="M31 6h18v12c0 5 9 8 9 18v32c0 4-2 6-6 6H28c-4 0-6-2-6-6V36c0-10 9-13 9-18z" />
      {cut('M22 46c8-6 11 5 18 1s10-6 18-1M31 14h18')}
    </>
  ),
  'seed-agro': (
    <path d="M37 74V46C20 46 10 35 10 20c17 0 27 8 30 20 3-15 13-25 31-25 0 19-11 30-28 31v28z" />
  ),
  fisheries: (
    <>
      <path d="M4 40c10-17 28-22 43-13 5 3 9 7 12 10l16-13c-3 10-3 22 0 32L59 43c-3 4-7 7-12 10-15 9-33 4-43-13z" />
      {cut('M26 28c5 7 5 17 0 24M16 37h.01')}
    </>
  ),
  'artificial-insemination': (
    <>
      <path d="M27 24C20 24 9 22 4 14c9-2 18-1 25 3h22c7-4 16-5 25-3-5 8-16 10-23 10l-2 26c-1 13-4 24-11 24S30 63 29 50z" />
      {cut('M33 35h.01M47 35h.01M31 54h18')}
    </>
  ),
  nursery: (
    <>
      <path d="M22 50h36l-5 21c-.5 2-2 3-4 3H31c-2 0-3.500-1-4-3zM37 46V31C26 31 18 24 18 13c11 0 18 5 21 13 2-11 9-18 23-18 0 14-8 22-19 23v15z" />
      {cut('M24 58h32')}
    </>
  ),
  sericulture: (
    <>
      <path d="M22 8h36v10H22zM22 62h36v10H22zM28 20h24v40H28z" />
      {cut('M28 32l24-7M28 41l24-7M28 50l24-7M28 59l24-7')}
    </>
  ),
  'handmade-paper': (
    <>
      <path d="M20 6h30l12 12v53c0 2-1 3-3 3H20c-2 0-3-1-3-3V9c0-2 1-3 3-3z" />
      {cut('M50 7v11h11M40 62V34M40 58c-11-9-11-19 0-28 11 9 11 19 0 28z')}
    </>
  ),
  'printing-pack': (
    <>
      <path d="M18 6h44l-3 8c4 16 6 38 3 60H18c-3-22-1-44 3-60z" />
      {cut('M20 15h40M50 44a10 10 0 1 1-20 0 10 10 0 0 1 20 0z')}
    </>
  ),
  healthcare: <path d="M31 8h18v23h23v18H49v23H31V49H8V31h23z" />,
};

export function Shelf() {
  return (
    <ul className={styles.shelf}>
      {ENTERPRISES.map((f) => (
        <li key={f.id}>
          <Link to={href.brac(f.id)}>
            <svg
              width={80}
              height={80}
              viewBox="0 0 80 80"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              {DRAWN[f.id]}
            </svg>
            <b>{f.title}</b>
            <span className="small">{f.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
