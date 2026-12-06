import { useEffect, useState } from 'react'
import { api } from './api'
import { RESOURCES } from './schema'

// Rows of referenced tables, used to label foreign keys ("3 · Toronto") and fill
// the dropdowns in forms. Cached per resource; invalidate() after a write.
const cache = new Map()

function load(resource) {
  if (!cache.has(resource)) {
    const promise = api.list(resource, { limit: 1000 }).then((res) => {
      const spec = RESOURCES[resource]
      return res.data.map((row) => {
        const id = row[spec.pk]
        const name = spec.display ? row[spec.display] : null
        return { id, label: name ? `${id} · ${name}` : String(id) }
      })
    })
    promise.catch(() => cache.delete(resource))
    cache.set(resource, promise)
  }
  return cache.get(resource)
}

export function invalidate(resource) {
  cache.delete(resource)
}

export function useLookup(resource) {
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
  }, [resource])

  // Ignore results left over from a previous resource.
  return state.resource === resource ? state : { resource, options: null, error: null }
}
