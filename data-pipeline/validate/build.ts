// The last step: the sample server's files against the contract, so that one `data:build` after new
// files came either succeeds or says what broke.
//
//   node data-pipeline/validate/build.ts
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { bundleSpec, makeValidator } from '../../tests/contract/spec.ts';
import { isMain } from '../lib/cli.ts';
import { readJson } from '../lib/io.ts';
import { ROOT, SAMPLE } from '../lib/paths.ts';

export function validateAll(): { checked: number; errors: string[] } {
  const validate = makeValidator(bundleSpec());
  const all = (dir: string) => readdirSync(dir).map((f) => path.join(dir, f));
  const files: [schema: string, file: string][] = [
    ['AdminAreas', SAMPLE.areas],
    ['Atlas', SAMPLE.atlas],
    ...all(SAMPLE.guides).map((f): [string, string] => ['DistrictGuide', f]),
    ...all(SAMPLE.districtMaps).map((f): [string, string] => ['GeoDistrict', f]),
  ];
  const errors = files.flatMap(([schema, file]) => {
    const wrong = validate({ $ref: `#/components/schemas/${schema}` }, readJson(file));
    return wrong ? [`${path.relative(ROOT, file)} (${schema}):\n${wrong}`] : [];
  });
  return { checked: files.length, errors };
}

export function main(): void {
  const { checked, errors } = validateAll();
  if (errors.length) throw new Error(`validate: ${errors.length} file(s)\n${errors.join('\n\n')}`);
  console.log(`validate: ${checked} files keep the contract`);
}

if (isMain(import.meta.url)) main();
