// The one field for choosing a district: all 64, grouped by division.
import { SelectField } from './form.tsx';

export function DistrictField({
  divisions,
  nameOf,
  value,
  onChange,
}: {
  divisions: readonly { id: string; name: string; district_ids: readonly string[] }[];
  nameOf: (id: string) => string | undefined;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <SelectField label="কোন জেলা" value={value} onChange={(e) => onChange(e.target.value)}>
      {divisions.map((v) => (
        <optgroup key={v.id} label={`${v.name} বিভাগ`}>
          {v.district_ids.map((id) => (
            <option key={id} value={id}>
              {nameOf(id)}
            </option>
          ))}
        </optgroup>
      ))}
    </SelectField>
  );
}
