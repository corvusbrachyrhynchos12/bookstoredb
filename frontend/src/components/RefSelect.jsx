import { useLookup } from '../lookup'
import { RESOURCES } from '../schema'

// Dropdown for a foreign-key column, filled from the referenced table.
// `emptyValue` is what the "none" choice sends.
export default function RefSelect({ id, col, value, onChange, invalid, emptyValue, ...rest }) {
  const { options, error } = useLookup(col.ref)
  const plural = RESOURCES[col.ref].label.toLowerCase()

  if (!options) {
    return (
      <select id={id} disabled {...rest}>
        <option>{error ? `Couldn’t load ${plural}` : `Loading ${plural}…`}</option>
      </select>
    )
  }

  const known = value === '' || value === emptyValue || options.some((o) => String(o.id) === value)
  return (
    <select id={id} value={value} aria-invalid={invalid} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="">{col.nullable && emptyValue === undefined ? '— none —' : 'Select…'}</option>
      {col.nullable && emptyValue !== undefined && <option value={emptyValue}>— none —</option>}
      {!known && <option value={value}>Missing record</option>}
      {options.map((o) => (
        <option key={o.id} value={String(o.id)}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
