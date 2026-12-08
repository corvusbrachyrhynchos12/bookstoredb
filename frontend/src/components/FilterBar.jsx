import { useState } from 'react'
import { useLookup } from '../lookup'
import { navigate } from '../route'
import { RESOURCES, visibleColumns } from '../schema'
import RefSelect from './RefSelect'

// A removable chip. Values that are IDs are shown by the record's name.
function Chip({ resource, column, value, onRemove }) {
  const spec = RESOURCES[resource]
  const isPk = column === spec.pk
  const col = spec.columns[column]
  const target = isPk ? resource : col.ref
  const { options } = useLookup(target)

  let text = value
  if (value === 'null') text = 'none'
  else if (target) text = options?.find((o) => String(o.id) === value)?.label ?? '…'
  const title = isPk ? 'Showing' : `${col.label} =`

  return (
    <span className="chip">
      {title} <strong>{text}</strong>
      <button type="button" aria-label={`Remove filter: ${title} ${text}`} onClick={onRemove}>×</button>
    </span>
  )
}

// Exact-match filters (?column=value) as removable chips. "null" matches NULL.
export default function FilterBar({ resource, filters }) {
  const columns = visibleColumns(resource)
  const [column, setColumn] = useState(columns[0][0])
  const [value, setValue] = useState('')
  const col = RESOURCES[resource].columns[column]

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
        <select aria-label="Filter column" value={column} onChange={(e) => {
          setColumn(e.target.value)
          setValue('')
        }}>
          {columns.map(([name, c]) => (
            <option key={name} value={name}>{c.label}</option>
          ))}
        </select>
        {col.ref ? (
          <RefSelect col={col} value={value} emptyValue="null" aria-label="Filter value" onChange={setValue} />
        ) : (
          <input aria-label="Filter value" placeholder="Exact value (null = empty)" value={value}
            onChange={(e) => setValue(e.target.value)} />
        )}
        <button type="submit" className="button" disabled={value.trim() === ''}>Filter</button>
      </form>

      {active.length > 0 && (
        <div className="chips">
          {active.map(([key, val]) => (
            <Chip key={key} resource={resource} column={key} value={val} onRemove={() => remove(key)} />
          ))}
          {active.length > 1 && (
            <button type="button" className="button small" onClick={() => navigate(resource, {})}>Clear all</button>
          )}
        </div>
      )}
    </div>
  )
}
