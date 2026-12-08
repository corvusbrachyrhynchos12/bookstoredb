import { useEffect, useState, useSyncExternalStore } from 'react'
import { api } from './api'
import { RESOURCES, formatCell } from './schema'

// Rows of referenced tables as { id, label }, so the UI can name a record without
// showing its primary key. Cached per resource; invalidate() after a write.
const cache = new Map()
const listeners = new Set()
let version = 0

async function fetchOptions(resource) {
  const spec = RESOURCES[resource]
  const { data } = await api.list(resource, { limit: 1000 })

  // One formatter per column in labelFrom; foreign keys use the target's label.
  const parts = await Promise.all(spec.labelFrom.map(async (name) => {
    const col = spec.columns[name]
    if (!col.ref) return (row) => formatCell(col, row[name])
    const labels = new Map((await load(col.ref)).map((o) => [o.id, o.label]))
    return (row) => labels.get(row[name])
  }))

  const named = data.map((row) => {
    const text = parts.map((part) => part(row)).filter(Boolean).join(spec.labelSep ?? ' · ')
    return { id: row[spec.pk], label: text ? `${spec.labelPrefix ?? ''}${text}` : `Unnamed ${spec.singular}` }
  })

  // Number records that would otherwise look identical.
  const total = new Map()
  for (const { label } of named) total.set(label, (total.get(label) ?? 0) + 1)
  const seen = new Map()
  return named.map(({ id, label }) => {
    if (total.get(label) === 1) return { id, label }
    seen.set(label, (seen.get(label) ?? 0) + 1)
    return { id, label: `${label} (${seen.get(label)})` }
  })
}

function load(resource) {
  if (!cache.has(resource)) {
    const promise = fetchOptions(resource)
    promise.catch(() => cache.delete(resource))
    cache.set(resource, promise)
  }
  return cache.get(resource)
}

// Labels can be built from other tables, so a write clears everything.
export function invalidate() {
  cache.clear()
  version += 1
  listeners.forEach((notify) => notify())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useLookup(resource) {
  const current = useSyncExternalStore(subscribe, () => version)
  const [state, setState] = useState({ resource, options: null, error: null })

  useEffect(() => {
    if (!resource) return
    let cancelled = false
    load(resource).then(
      (options) => !cancelled && setState({ resource, options, error: null }),
      (error) => !cancelled && setState({ resource, options: null, error }),
    )
    return () => {
      cancelled = true
    }
  }, [resource, current])

  // Ignore results left over from a previous resource.
  return state.resource === resource ? state : { resource, options: null, error: null }
}
