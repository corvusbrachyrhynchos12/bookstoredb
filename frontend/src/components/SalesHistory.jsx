import { useEffect, useState } from 'react'
import { api } from '../api'
import { PAYMENT_TYPES, money } from '../schema'
import ErrorBox from './ErrorBox'

// Purchases rung up together share a time, cashier and payment type.
function groupSales(rows) {
  const sales = new Map()
  for (const row of rows) {
    const key = `${row.timestamp}|${row.cashier_id}|${row.payment_type}`
    if (!sales.has(key)) sales.set(key, { key, ...row, lines: [] })
    sales.get(key).lines.push(row)
  }
  return [...sales.values()]
}

export default function SalesHistory() {
  const [state, setState] = useState({ rows: null, error: null })

  useEffect(() => {
    let cancelled = false
    api.sales().then(
      (res) => !cancelled && setState({ rows: res.data, error: null }),
      (error) => !cancelled && setState({ rows: null, error }),
    )
    return () => {
      cancelled = true
    }
  }, [])

  const sales = state.rows && groupSales(state.rows)

  return (
    <section className="resource">
      <header className="resource-header">
        <div>
          <h1>Sales history</h1>
          <p className="muted">Newest first. Amounts use each product’s current price.</p>
        </div>
      </header>

      <ErrorBox error={state.error} />
      {!sales && !state.error && <p className="muted">Loading…</p>}
      {sales?.length === 0 && <p className="muted">No sales yet.</p>}

      {sales?.map((sale) => (
        <article key={sale.key} className="panel">
          <header className="panel-head sale-head">
            <strong>{sale.timestamp ? sale.timestamp.replace('T', ' ') : 'No date'}</strong>
            <span className="muted">
              {[sale.cashier, sale.branch, PAYMENT_TYPES[sale.payment_type]].filter(Boolean).join(' · ')}
            </span>
            <strong>{money(sale.lines.reduce((sum, l) => sum + (l.price ?? 0) * l.quantity, 0))}</strong>
          </header>
          <ul className="lines">
            {sale.lines.map((l) => (
              <li key={l.purchase_id} className="line">
                <span className="line-name">{l.product ?? 'Unknown product'}</span>
                <span className="muted">{l.quantity > 0 ? `× ${l.quantity}` : 'No item recorded'}</span>
                <span>{money((l.price ?? 0) * l.quantity)}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  )
}
