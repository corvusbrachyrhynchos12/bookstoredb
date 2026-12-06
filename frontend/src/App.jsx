import ResourceView from './components/ResourceView'
import { href, useRoute } from './route'
import { RESOURCES } from './schema'

const GROUPS = [
  ['Store', ['branches', 'employees']],
  ['Catalog', ['vendors', 'products', 'product-instances', 'books']],
  ['Sales', ['purchases', 'transactions']],
]

export default function App() {
  const { resource, filters } = useRoute()

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Tables">
        <a className="brand" href={href('branches')}>
          <span className="brand-mark" aria-hidden>📚</span> Bookstore
        </a>
        {GROUPS.map(([group, names]) => (
          <div key={group} className="nav-group">
            <span className="nav-heading">{group}</span>
            {names.map((name) => (
              <a key={name} href={href(name)} className={name === resource ? 'active' : undefined}
                aria-current={name === resource ? 'page' : undefined}>
                {RESOURCES[name].label}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <main className="content">
        {/* Keyed so paging and dialogs reset when the table or filters change. */}
        <ResourceView key={`${resource}?${new URLSearchParams(filters)}`} resource={resource} filters={filters} />
      </main>
    </div>
  )
}
