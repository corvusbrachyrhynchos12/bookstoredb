import { useState } from 'react'
import { navigate } from '../route'
import { RESOURCES } from '../schema'

// Exact-match filters (?column=value) as removable chips. "null" matches NULL.
export default function FilterBar({ resource, filters }) {
  const spec = RESOURCES[resource]
  const columns = Object.entries(spec.columns)
  const [column, setColumn] = useState(columns[0][0])
  const [value, setValue] = useState('')

  const active = Object.entries(filters)

  function add() {
    if (value.trim() === '') return
    navigate(resource, { ...filters, [column]: value.trim() })
    setValue('')
  }

  function remove(key) {
    const { [key]: _, ...rest } = filters
    navigate(resource, rest)
  }

  return (
    <div className="filter-bar">
      <form
        className="filter-form"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <select aria-label="Filter column" value={column} onChange={(e) => setColumn(e.target.value)}>
          {columns.map(([name, col]) => (
            <option key={name} value={name}>{col.label}</option>
          ))}
        </select>
        <input aria-label="Filter value" placeholder="equals… (or null)" value={value}
          onChange={(e) => setValue(e.target.value)} />
        <button type="submit" className="button" disabled={value.trim() === ''}>Filter</button>
      </form>

      {active.length > 0 && (
        <div className="chips">
          {active.map(([key, val]) => (
            <span key={key} className="chip">
              {spec.columns[key].label} = <strong>{val}</strong>
              <button type="button" aria-label={`Remove ${key} filter`} onClick={() => remove(key)}>×</button>
            </span>
          ))}
          {active.length > 1 && (
            <button type="button" className="button small" onClick={() => navigate(resource, {})}>Clear all</button>
          )}
        </div>
      )}
    </div>
  )
}
