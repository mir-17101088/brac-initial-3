// Minimal parser for BRAC's Google My Maps KML export: Folder → Placemark → ExtendedData.
// The file is machine-written and regular, so a scanner is enough (no XML dependency).
// It records which values came wrapped in CDATA, for the data-quality report.

export interface KmlPlacemark {
  /** 0-based position in the file: the only stable handle the KML offers. */
  index: number;
  /** Name of the enclosing <Folder> (BRAC's division grouping). */
  folder: string;
  name: string;
  data: Record<string, string>;
  /** [lon, lat] from <Point><coordinates>. */
  point: [number, number] | null;
  styleUrl: string | null;
  /** Fields (including "name") whose raw value was a CDATA section. */
  cdataFields: string[];
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeXml(raw: string): { text: string; cdata: boolean } {
  const cdata = /<!\[CDATA\[/.test(raw);
  let text = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_m, inner: string) =>
    // Mark CDATA content so entity decoding below leaves it alone.
    inner.replace(/&/g, '\u0000AMP\u0000'),
  );
  text = text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (m, ent: string) => {
    if (ent.startsWith('#x')) return String.fromCodePoint(parseInt(ent.slice(2), 16));
    if (ent.startsWith('#')) return String.fromCodePoint(parseInt(ent.slice(1), 10));
    return ENTITIES[ent] ?? m;
  });
  text = text.split('\u0000AMP\u0000').join('&');
  return { text, cdata };
}

function firstTag(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? (m[1] ?? '') : null;
}

export function parseKml(xml: string): KmlPlacemark[] {
  const out: KmlPlacemark[] = [];
  // Walk folders in order; placemarks outside any folder get folder "".
  const folderRe = /<Folder>([\s\S]*?)<\/Folder>/g;
  const chunks: { folder: string; body: string }[] = [];
  let m: RegExpExecArray | null;
  let any = false;
  while ((m = folderRe.exec(xml)) !== null) {
    any = true;
    const body = m[1] ?? '';
    const name = /^\s*<name>([\s\S]*?)<\/name>/.exec(body);
    chunks.push({ folder: name ? decodeXml(name[1] ?? '').text.trim() : '', body });
  }
  if (!any) chunks.push({ folder: '', body: xml });

  let index = 0;
  for (const { folder, body } of chunks) {
    const pmRe = /<Placemark>([\s\S]*?)<\/Placemark>/g;
    let p: RegExpExecArray | null;
    while ((p = pmRe.exec(body)) !== null) {
      const pm = p[1] ?? '';
      const cdataFields: string[] = [];
      const rawName = firstTag(pm, 'name') ?? '';
      const name = decodeXml(rawName);
      if (name.cdata) cdataFields.push('name');

      const data: Record<string, string> = {};
      const dataRe =
        /<Data name="([^"]+)">\s*(?:<value>([\s\S]*?)<\/value>|<value\s*\/>)\s*<\/Data>/g;
      let d: RegExpExecArray | null;
      while ((d = dataRe.exec(pm)) !== null) {
        const key = d[1] ?? '';
        const value = decodeXml(d[2] ?? '');
        if (value.cdata) cdataFields.push(key);
        data[key] = value.text;
      }

      const coords = firstTag(pm, 'coordinates');
      let point: [number, number] | null = null;
      if (coords !== null) {
        const [lon, lat] = coords.trim().split(',').map(Number);
        if (Number.isFinite(lon) && Number.isFinite(lat)) point = [lon as number, lat as number];
      }

      out.push({
        index: index++,
        folder,
        name: name.text.trim(),
        data,
        point,
        styleUrl: firstTag(pm, 'styleUrl'),
        cdataFields,
      });
    }
  }
  return out;
}
