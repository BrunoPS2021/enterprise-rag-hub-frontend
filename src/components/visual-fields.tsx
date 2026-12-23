import { Field } from './hub-shared';
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <Field label={label}><div className="color-field"><input type="color" aria-label={`${label} — selecionar`} value={value} onChange={e => onChange(e.target.value)}/><input aria-label={`${label} — hexadecimal`} value={value} pattern="#[a-fA-F0-9]{6}" required onChange={e => onChange(e.target.value)}/></div></Field>;
}
