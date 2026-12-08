import { useEffect, useState } from 'react'
import { DEFAULT_RESOURCE, RESOURCES, SHOP_PAGES } from './schema'

// The location hash holds the current view, e.g. #/employees?branch_id=3,
// so filtered views survive a reload and foreign-key cells can link to them.
function parse() {
  const [path, qs = ''] = window.location.hash.replace(/^#\/?/, '').split('?')
  if (SHOP_PAGES[path]) return { resource: path, filters: {} }
  const resource = RESOURCES[path] ? path : DEFAULT_RESOURCE
  const filters = Object.fromEntries(
    [...new URLSearchParams(qs)].filter(([key]) => key in RESOURCES[resource].columns),
  )
  return { resource, filters }
}

export function href(resource, filters = {}) {
  const qs = new URLSearchParams(filters).toString()
  return `#/${resource}${qs ? `?${qs}` : ''}`
}

export function navigate(resource, filters) {
  window.location.hash = href(resource, filters)
}

export function useRoute() {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const onChange = () => setRoute(parse())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
