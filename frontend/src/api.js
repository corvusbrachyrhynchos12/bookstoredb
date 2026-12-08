// Thin wrapper over the Flask JSON API. Every error response from app.py is
// {"error": "...", "detail"?: "..."}, which becomes an ApiError here.
export class ApiError extends Error {
  constructor(status, message, detail) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

async function request(method, path, body) {
  let res
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "Can't reach the backend — is app.py running on port 5000?")
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    // Vite's proxy returns an empty/HTML 5xx when Flask isn't running.
  }

  if (!res.ok) {
    if (!data?.error && res.status >= 500) {
      throw new ApiError(res.status, "Can't reach the backend — is app.py running on port 5000?")
    }
    throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`, data?.detail)
  }
  return data
}

const enc = encodeURIComponent

export const api = {
  list(resource, { filters = {}, limit, offset } = {}) {
    const params = new URLSearchParams(filters)
    if (limit !== undefined) params.set('limit', limit)
    if (offset !== undefined) params.set('offset', offset)
    const qs = params.toString()
    return request('GET', qs ? `${resource}?${qs}` : resource)
  },
  get: (resource, id) => request('GET', `${resource}/${enc(id)}`),
  create: (resource, fields) => request('POST', resource, fields),
  update: (resource, id, fields) => request('PATCH', `${resource}/${enc(id)}`, fields),
  remove: (resource, id) => request('DELETE', `${resource}/${enc(id)}`),
  stock: (branchId) => request('GET', `shop/stock?branch_id=${enc(branchId)}`),
  sales: () => request('GET', 'shop/sales'),
  checkout: (cart) => request('POST', 'checkout', cart),
}
