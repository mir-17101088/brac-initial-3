// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  fitProjection,
  labelPoint,
  pointInPolygons,
  project,
  ringsToPath,
  type MultiPolygonCoords,
} from './geo.ts';
import { parseKml } from './kml.ts';
import { bnToLatinDigits, initialsAgree, latinToBnDigits, slugify } from './text.ts';

describe('text', () => {
  it('slugifies English names', () => {
    expect(slugify("Cox's Bazar")).toBe('coxs-bazar');
    expect(slugify('Barishal Sadar (Kotwali)')).toBe('barishal-sadar-kotwali');
  });
  it('converts digits both ways', () => {
    expect(bnToLatinDigits('৪৬৩')).toBe('463');
    expect(latinToBnDigits('463')).toBe('৪৬৩');
  });
  it('checks transliteration initials', () => {
    expect(initialsAgree('Kotwali', 'কোতোয়ালী')).toBe(true);
    expect(initialsAgree('Wari', 'ওয়ারী')).toBe(true);
    expect(initialsAgree('Joydebpur', 'গাজীপুর সদর')).toBe(false);
  });
});

describe('kml', () => {
  const xml = `<kml><Document><Folder><name>Dhaka</name>
    <Placemark><name><![CDATA[C & b bazar]]></name><styleUrl>#icon-1899</styleUrl>
      <ExtendedData>
        <Data name="Branch_Code"><value>463.0</value></Data>
        <Data name="CSP_Type"><value/></Data>
        <Data name="District"><value><![CDATA[Cox's Bazar]]></value></Data>
        <Data name="Address"><value>গ্রাম &amp; পোস্ট,
থানা: রামু</value></Data>
      </ExtendedData>
      <Point><coordinates>
        89.645965,23.745103,0
      </coordinates></Point>
    </Placemark></Folder></Document></kml>`;

  it('reads folders, data, CDATA, entities and the point', () => {
    const [pm] = parseKml(xml);
    expect(pm).toMatchObject({
      index: 0,
      folder: 'Dhaka',
      name: 'C & b bazar',
      point: [89.645965, 23.745103],
      styleUrl: '#icon-1899',
      cdataFields: ['name', 'District'],
    });
    expect(pm?.data).toEqual({
      Branch_Code: '463.0',
      CSP_Type: '',
      District: "Cox's Bazar",
      Address: 'গ্রাম & পোস্ট,\nথানা: রামু',
    });
  });
});

describe('geo', () => {
  const square: MultiPolygonCoords = [
    [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ],
  ];

  it('point in polygon respects holes', () => {
    expect(pointInPolygons([1, 1], square)).toBe(true);
    expect(pointInPolygons([5, 5], square)).toBe(false);
    expect(pointInPolygons([11, 5], square)).toBe(false);
  });

  it('fits a Web Mercator projection into a viewBox', () => {
    const { projection, width, height } = fitProjection(
      { minX: 89, minY: 23, maxX: 90, maxY: 24 },
      1000,
      10,
    );
    expect(width).toBe(1000);
    const [x0, y0] = project([89, 24], projection);
    const [x1, y1] = project([90, 23], projection);
    expect(x0).toBeCloseTo(10, 6);
    expect(y0).toBeCloseTo(10, 6);
    expect(x1).toBeCloseTo(990, 6);
    expect(y1).toBeCloseTo(height - 10, 0);
  });

  it('encodes rings as relative integer paths', () => {
    const pr = { type: 'web-mercator-unit' as const, k: 1, tx: 0, ty: 0 };
    // Identity-ish check through a projection that keeps integer steps is awkward, so test shape.
    const d = ringsToPath(
      [
        [
          [89, 23],
          [89.1, 23],
          [89.1, 23.1],
          [89, 23],
        ],
      ],
      { ...pr, k: 100000 },
    );
    expect(d).toMatch(/^M-?\d+ -?\d+l(-?\d+[ -]?-?\d+ ?)+z$/);
  });

  it('puts the label point inside a concave shape', () => {
    const u: MultiPolygonCoords = [
      [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [7, 10],
          [7, 3],
          [3, 3],
          [3, 10],
          [0, 10],
          [0, 0],
        ],
      ],
    ];
    const p = labelPoint(u, 0.01);
    expect(pointInPolygons(p, u)).toBe(true);
  });
});
