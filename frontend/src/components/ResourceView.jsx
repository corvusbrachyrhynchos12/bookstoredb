import { useEffect, useState } from 'react'
import { api } from '../api'
import { invalidate, useLookup } from '../lookup'
import { href } from '../route'
import { RESOURCES, formatCell, visibleColumns } from '../schema'
import ErrorBox from './ErrorBox'
import FilterBar from './FilterBar'
import Modal from './Modal'
import RowForm from './RowForm'

const PAGE_SIZES = [25, 50, 100, 250]

function RefCell({ col, value }) {
  const { options, error } = useLookup(col.ref)
  const target = RESOURCES[col.ref]
  const label = options?.find((o) => o.id === value)?.label
  return <a href={href(col.ref, { [target.pk]: value })}>{label ?? (options || error ? 'View record' : '…')}</a>
}

// Header and body cells share this so a column always lines up. Only amounts are
// right-aligned; IDs, phone numbers and ZIP codes are identifiers, not quantities.
function columnClass(col) {
  if (col.type === 'float') return 'num'
  if (col.type === 'blob') return 'mono truncate'
  return undefined
}

function Cell({ col, value }) {
  if (value === null || value === undefined) return <span className="null" title="No value">—</span>
  if (col.ref) return <RefCell col={col} value={value} />
  return formatCell(col, value)
}

export default function ResourceView({ resource, filters }) {
  const spec = RESOURCES[resource]
  const columns = visibleColumns(resource)
  const { options: names } = useLookup(resource)
  const nameOf = (row) => names?.find((o) => o.id === row[spec.pk])?.label

  const [pageSize, setPageSize] = useState(50)
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)
  // `key` records which request the result belongs to; while it lags behind, we're loading.
  const requestKey = `${page}:${pageSize}:${reloadKey}`
  const [fetched, setFetched] = useState({ key: null, result: null, error: null })
  const { result, error } = fetched
  const loading = fetched.key !== requestKey

  const [editing, setEditing] = useState(null) // { row: null } for create, { row } for edit
  const [deleting, setDeleting] = useState(null)
  const [deleteError, setDeleteError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let cancelled = false
    api.list(resource, { filters, limit: pageSize, offset: page * pageSize }).then(
      (res) => !cancelled && setFetched({ key: requestKey, result: res, error: null }),
      (err) => !cancelled && setFetched((f) => ({ key: requestKey, result: f.result, error: err })),
    )
    return () => {
      cancelled = true
    }
  }, [resource, filters, page, pageSize, requestKey])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 3000)
    return () => clearTimeout(t)
  }, [notice])

  const reload = () => {
    invalidate()
    setReloadKey((k) => k + 1)
  }

  async function confirmDelete() {
    const id = deleting[spec.pk]
    try {
      await api.remove(resource, id)
      setDeleting(null)
      setNotice(`Deleted ${spec.singular}`)
      reload()
    } catch (err) {
      setDeleteError(err)
    }
  }

  const rows = result?.data ?? []
  const first = page * pageSize + 1
  const hasNext = rows.length === pageSize

  return (
    <section className="resource">
      <header className="resource-header">
        <div>
          <h1>{spec.label}</h1>
          <p className="muted">{spec.description}</p>
        </div>
        <div className="actions">
          <button type="button" className="button" onClick={reload} disabled={loading}>Refresh</button>
          <button type="button" className="button primary" onClick={() => setEditing({ row: null })}>
            + New {spec.singular}
          </button>
        </div>
      </header>

      <ErrorBox error={error} />

      <div className="panel">
        <FilterBar key={resource} resource={resource} filters={filters} />

        <div className={`table-wrap${loading ? ' is-loading' : ''}`}>
          <table>
            <thead>
              <tr>
                {columns.map(([name, col]) => (
                  <th key={name} className={columnClass(col)}>
                    {col.label}
                  </th>
                ))}
                <th className="row-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row[spec.pk]}>
                  {columns.map(([name, col]) => (
                    <td key={name} className={columnClass(col)}>
                      <Cell col={col} value={row[name]} />
                    </td>
                  ))}
                  <td className="row-actions">
                    <button type="button" className="button small" onClick={() => setEditing({ row })}>Edit</button>
                    <button type="button" className="button small danger-outline" onClick={() => {
                      setDeleteError(null)
                      setDeleting(row)
                    }}>Delete</button>
                  </td>
                </tr>
              ))}
              {!error && rows.length === 0 && (
                <tr>
                  <td colSpan={columns.length + 1} className="empty">
                    {loading ? 'Loading…' : page > 0 ? 'No more rows.' : Object.keys(filters).length ? 'No rows match these filters.' : `No ${spec.label.toLowerCase()} yet.`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="pager">
          <span className="muted">
            {rows.length > 0 ? `Rows ${first}–${first + rows.length - 1}` : ''}
          </span>
          <label className="muted">
            Per page{' '}
            <select value={pageSize} onChange={(e) => {
              setPageSize(Number(e.target.value))
              setPage(0)
            }}>
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <div className="actions">
            <button type="button" className="button" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>
              ← Prev
            </button>
            <button type="button" className="button" disabled={!hasNext || loading} onClick={() => setPage((p) => p + 1)}>
              Next →
            </button>
          </div>
        </footer>
      </div>

      {editing && (
        <RowForm
          resource={resource}
          row={editing.row}
          name={editing.row && nameOf(editing.row)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setNotice(`${editing.row ? 'Saved' : 'Created'} ${spec.singular}`)
            setEditing(null)
            reload()
          }}
        />
      )}

      {deleting && (
        <Modal
          title={`Delete ${nameOf(deleting) ?? `this ${spec.singular}`}?`}
          onClose={() => setDeleting(null)}
          onSubmit={confirmDelete}
          footer={
            <>
              <button type="button" className="button" onClick={() => setDeleting(null)}>Cancel</button>
              <button type="submit" className="button danger">Delete</button>
            </>
          }
        >
          <p>This permanently removes the row from the database. It can’t be undone.</p>
          <ErrorBox error={deleteError} />
        </Modal>
      )}

      {notice && <div className="toast" role="status">{notice}</div>}
    </section>
  )
}
