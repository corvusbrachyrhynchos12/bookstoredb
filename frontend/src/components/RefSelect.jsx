import { useLookup } from '../lookup'
import { RESOURCES } from '../schema'

// Dropdown for a foreign-key column, filled from the referenced table.
// Falls back to a plain number input if that table can't be loaded.
export default function RefSelect({ id, col, value, onChange, invalid }) {
  const { options, error } = useLookup(col.ref)

  if (error) {
    return (
      <input id={id} type="number" step="1" value={value} aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value)} />
    )
  }

  if (!options) {
    return (
      <select id={id} disabled>
        <option>Loading {RESOURCES[col.ref].label.toLowerCase()}…</option>
      </select>
    )
  }

  const known = value === '' || options.some((o) => String(o.id) === value)
  return (
    <select id={id} value={value} aria-invalid={invalid} onChange={(e) => onChange(e.target.value)}>
      <option value="">{col.nullable ? '— none —' : 'Select…'}</option>
      {!known && <option value={value}>{value} (not found)</option>}
      {options.map((o) => (
        <option key={o.id} value={String(o.id)}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
