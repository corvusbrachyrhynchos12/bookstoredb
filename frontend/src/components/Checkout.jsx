import { useEffect, useState } from 'react'
import { api } from '../api'
import { invalidate } from '../lookup'
import { PAYMENT_TYPES, money } from '../schema'
import ErrorBox from './ErrorBox'

export default function Checkout({ cart, setCart }) {
  const [staff, setStaff] = useState(null) // employees who have a branch
  const [stock, setStock] = useState({ branchId: null, products: [] })
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [receipt, setReceipt] = useState(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([api.list('employees', { limit: 1000 }), api.list('branches', { limit: 1000 })]).then(
      ([employees, branches]) => {
        if (cancelled) return
        const city = new Map(branches.data.map((b) => [b.branch_id, b.location_city]))
        setStaff(employees.data
          .filter((e) => e.branch_id !== null)
          .map((e) => ({ id: String(e.employee_id), name: e.employee_name, branchId: e.branch_id, city: city.get(e.branch_id) }))
          .sort((a, b) => String(a.name).localeCompare(String(b.name))))
      },
      (err) => !cancelled && setError(err),
    )
    return () => {
      cancelled = true
    }
  }, [])

  const cashier = staff?.find((s) => s.id === cart.cashierId)
  const branchId = cashier?.branchId ?? null

  useEffect(() => {
    if (branchId === null) return
    let cancelled = false
    api.stock(branchId).then(
      (res) => !cancelled && setStock({ branchId, products: res.data }),
      (err) => !cancelled && setError(err),
    )
    return () => {
      cancelled = true
    }
  }, [branchId, reloadKey])

  const loaded = branchId !== null && stock.branchId === branchId
  const products = loaded ? stock.products : []
  const shown = products.filter((p) => String(p.display_name).toLowerCase().includes(search.trim().toLowerCase()))
  const lines = products.filter((p) => cart.items[p.product_serial])
    .map((p) => ({ ...p, quantity: cart.items[p.product_serial] }))
  const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0)
  const short = lines.some((l) => l.quantity > l.in_stock)

  function setQuantity(serial, quantity) {
    setReceipt(null)
    setError(null)
    setCart((c) => {
      const items = { ...c.items, [serial]: quantity }
      if (quantity < 1) delete items[serial]
      return { ...c, items }
    })
  }

  function chooseCashier(id) {
    const next = staff.find((s) => s.id === id)
    setError(null)
    // Stock differs between branches, so a cart can't move across them.
    setCart((c) => ({ ...c, cashierId: id, items: next?.branchId === branchId ? c.items : {} }))
  }

  async function completeSale() {
    setSaving(true)
    setError(null)
    try {
      const sale = await api.checkout({
        cashier_id: Number(cart.cashierId),
        payment_type: Number(cart.paymentType),
        items: lines.map((l) => ({ product_serial: l.product_serial, quantity: l.quantity })),
      })
      invalidate()
      setReceipt(sale)
      setCart((c) => ({ ...c, paymentType: '', items: {} }))
    } catch (err) {
      setError(err)
    }
    setSaving(false)
    setReloadKey((k) => k + 1)
  }

  return (
    <section className="resource">
      <header className="resource-header">
        <div>
          <h1>New sale</h1>
          <p className="muted">Choose a cashier, add items to the cart, then take payment.</p>
        </div>
        <div className="field">
          <label htmlFor="cashier">Cashier</label>
          <select id="cashier" value={cart.cashierId} disabled={!staff || saving} onChange={(e) => chooseCashier(e.target.value)}>
            <option value="">{staff ? 'Select…' : 'Loading…'}</option>
            {staff?.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.city}</option>)}
          </select>
        </div>
      </header>

      <ErrorBox error={error} />

      <div className="shop">
        <div className="panel">
          <div className="panel-head">
            <input type="search" aria-label="Search products" placeholder="Search products" value={search}
              disabled={!loaded} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {!loaded ? (
            <p className="note muted">{cashier ? 'Loading…' : 'Choose a cashier to see their branch’s stock.'}</p>
          ) : shown.length === 0 ? (
            <p className="note muted">{products.length ? 'No products match.' : 'This branch has no stock.'}</p>
          ) : (
            <ul className="lines">
              {shown.map((p) => {
                const inCart = cart.items[p.product_serial] ?? 0
                return (
                  <li key={p.product_serial} className="line">
                    <span className="line-name">
                      {p.display_name}
                      <small className="muted">{p.in_stock > 0 ? `${p.in_stock} in stock` : 'Sold out'}</small>
                    </span>
                    <span>{money(p.price)}</span>
                    <button type="button" className="button small" disabled={saving || inCart >= p.in_stock}
                      aria-label={`Add ${p.display_name} to cart`} onClick={() => setQuantity(p.product_serial, inCart + 1)}>
                      Add
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <aside className="panel" aria-label="Cart">
          <div className="panel-head"><h2>Cart</h2></div>
          {lines.length === 0 ? (
            <p className="note muted" role="status">
              {receipt ? `Sale complete: ${receipt.items} item${receipt.items === 1 ? '' : 's'}, ${money(receipt.total)}.` : 'The cart is empty.'}
            </p>
          ) : (
            <ul className="lines">
              {lines.map((l) => (
                <li key={l.product_serial} className="line">
                  <span className="line-name">
                    {l.display_name}
                    <small className={l.quantity > l.in_stock ? 'warning' : 'muted'}>
                      {l.quantity > l.in_stock ? `Only ${l.in_stock} left` : money(l.price * l.quantity)}
                    </small>
                  </span>
                  <span className="stepper">
                    <button type="button" className="button small" disabled={saving} aria-label={`One fewer ${l.display_name}`}
                      onClick={() => setQuantity(l.product_serial, l.quantity - 1)}>−</button>
                    {l.quantity}
                    <button type="button" className="button small" disabled={saving || l.quantity >= l.in_stock}
                      aria-label={`One more ${l.display_name}`} onClick={() => setQuantity(l.product_serial, l.quantity + 1)}>+</button>
                  </span>
                  <button type="button" className="button small danger-outline" disabled={saving}
                    onClick={() => setQuantity(l.product_serial, 0)}>Remove</button>
                </li>
              ))}
            </ul>
          )}
          <div className="cart-foot">
            <div className="total"><span>Total</span><span>{money(total)}</span></div>
            <div className="field">
              <label htmlFor="payment">Payment</label>
              <select id="payment" value={cart.paymentType} disabled={saving}
                onChange={(e) => setCart((c) => ({ ...c, paymentType: e.target.value }))}>
                <option value="">Select…</option>
                {Object.entries(PAYMENT_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <button type="button" className="button primary" onClick={completeSale}
              disabled={saving || lines.length === 0 || short || !cart.paymentType}>
              {saving ? 'Saving…' : 'Complete sale'}
            </button>
          </div>
        </aside>
      </div>
    </section>
  )
}
