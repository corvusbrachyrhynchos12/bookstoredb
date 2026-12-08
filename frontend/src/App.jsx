import { useState } from 'react'
import Checkout from './components/Checkout'
import ResourceView from './components/ResourceView'
import SalesHistory from './components/SalesHistory'
import { href, useRoute } from './route'
import { EMPTY_CART, RESOURCES, SHOP_PAGES } from './schema'

// Top-level tabs, each with a second row of tabs for its tables.
const SECTIONS = [
  ['Store', ['branches', 'employees']],
  ['Catalog', ['products', 'product-instances', 'vendors']],
  ['Sales', ['checkout', 'sales']],
]

function Tab({ to, selected, current, children }) {
  return (
    <a className={`tab${selected ? ' active' : ''}`} href={href(to)} aria-current={current}>
      {children}
    </a>
  )
}

export default function App() {
  const { resource, filters } = useRoute()
  // Held here so the cart survives switching tabs.
  const [cart, setCart] = useState(EMPTY_CART)
  const [section, tables] = SECTIONS.find(([, names]) => names.includes(resource))

  return (
    <>
      <header className="topbar">
        <div className="topbar-row">
          <span className="brand"><span aria-hidden>📚</span> Bookstore</span>
          <nav className="tabs" aria-label="Sections">
            {SECTIONS.map(([name, names]) => (
              <Tab key={name} to={names[0]} selected={name === section}
                current={name === section ? 'true' : undefined}>
                {name}
              </Tab>
            ))}
          </nav>
        </div>
      </header>
      <main className="content">
        <nav className="tabs subtabs" aria-label={`${section} pages`}>
          {tables.map((name) => (
            <Tab key={name} to={name} selected={name === resource}
              current={name === resource ? 'page' : undefined}>
              {SHOP_PAGES[name] ?? RESOURCES[name].label}
            </Tab>
          ))}
        </nav>
        {resource === 'checkout' && <Checkout cart={cart} setCart={setCart} />}
        {resource === 'sales' && <SalesHistory />}
        {/* Keyed so paging and dialogs reset when the table or filters change. */}
        {RESOURCES[resource] && (
          <ResourceView key={`${resource}?${new URLSearchParams(filters)}`} resource={resource} filters={filters} />
        )}
      </main>
    </>
  )
}
