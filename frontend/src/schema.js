// Mirrors RESOURCES in ../app.py. Column types decide which input each form field uses;
// `ref` points a foreign-key column at the resource it references.
// Primary keys are never shown; `labelFrom` lists the columns that name a record instead.
// books is left out: its only column is the primary key. purchase and transaction
// are left out because the shopping cart pages write and read them.
export const RESOURCES = {
  branches: {
    table: 'branch',
    label: 'Branches',
    singular: 'branch',
    labelFrom: ['location_city'],
    description: 'Store locations.',
    pk: 'branch_id',
    columns: {
      branch_id: { type: 'int', nullable: false, label: 'ID' },
      location_Address: { type: 'str', nullable: true, label: 'Address' },
      location_city: { type: 'str', nullable: true, label: 'City' },
      location_zip: { type: 'int', nullable: true, label: 'ZIP' },
      phone_ext: { type: 'int', nullable: true, label: 'Phone ext.' },
    },
  },
  vendors: {
    table: 'vendor',
    label: 'Vendors',
    singular: 'vendor',
    labelFrom: ['contract_start', 'contract_end'],
    labelPrefix: 'Contract ',
    labelSep: ' to ',
    description: 'Suppliers and their contract dates.',
    pk: 'vendor_id',
    columns: {
      vendor_id: { type: 'int', nullable: false, label: 'ID' },
      contract_start: { type: 'date', nullable: true, label: 'Contract start' },
      contract_end: { type: 'date', nullable: true, label: 'Contract end' },
      contract_file_hash: { type: 'blob', nullable: true, label: 'Contract file hash' },
    },
  },
  employees: {
    table: 'employee',
    label: 'Employees',
    singular: 'employee',
    labelFrom: ['employee_name'],
    description: 'Staff, their branch and supervisor.',
    pk: 'employee_id',
    columns: {
      employee_id: { type: 'int', nullable: false, label: 'ID' },
      employee_name: { type: 'str', nullable: true, label: 'Name' },
      branch_id: { type: 'int', nullable: true, label: 'Branch', ref: 'branches' },
      phone_number: { type: 'int', nullable: true, label: 'Phone' },
      salary: { type: 'float', nullable: true, label: 'Salary' },
      start_date: { type: 'date', nullable: true, label: 'Start date' },
      position_id: { type: 'int', nullable: true, label: 'Position code' },
      supervisor_id: { type: 'int', nullable: true, label: 'Supervisor', ref: 'employees' },
    },
  },
  products: {
    table: 'product',
    label: 'Products',
    singular: 'product',
    labelFrom: ['display_name'],
    description: 'Items the store sells, with price and vendor.',
    pk: 'product_serial',
    columns: {
      product_serial: { type: 'int', nullable: false, label: 'Serial' },
      display_name: { type: 'str', nullable: true, label: 'Name' },
      vendor_id: { type: 'int', nullable: false, label: 'Vendor', ref: 'vendors' },
      price: { type: 'float', nullable: false, label: 'Price' },
    },
  },
  'product-instances': {
    table: 'product_instance',
    label: 'Inventory',
    singular: 'inventory item',
    labelFrom: ['product_serial', 'branch_id', 'stock_date'],
    description: 'Every copy assigned to a branch, including ones already sold.',
    pk: 'product_id',
    columns: {
      product_id: { type: 'int', nullable: false, label: 'ID' },
      stock_date: { type: 'date', nullable: true, label: 'Stock date' },
      branch_id: { type: 'int', nullable: true, label: 'Branch', ref: 'branches' },
      product_serial: { type: 'int', nullable: true, label: 'Product', ref: 'products' },
    },
  },
}

export const DEFAULT_RESOURCE = 'branches'

export const EMPTY_CART = { cashierId: '', paymentType: '', items: {} } // items: product_serial -> quantity

// Pages that aren't a single table.
export const SHOP_PAGES = { checkout: 'New sale', sales: 'Sales history' }

export const money = (amount) => Number(amount).toLocaleString(undefined, { style: 'currency', currency: 'USD' })

// The database stores payment types as bare numbers; rename these once their meaning is known.
export const PAYMENT_TYPES = { 1: 'Type 1', 2: 'Type 2', 3: 'Type 3', 4: 'Type 4' }

// Every column except the primary key.
export function visibleColumns(resource) {
  const { columns, pk } = RESOURCES[resource]
  return Object.entries(columns).filter(([name]) => name !== pk)
}

// Form value (always a string) -> JSON value the API accepts.
export function toApiValue(col, raw) {
  const text = raw.trim()
  if (text === '') return null
  return col.type === 'int' || col.type === 'float' ? Number(text) : text
}

// API value -> string for a form input.
export function toFormValue(col, value) {
  if (value === null || value === undefined) return ''
  if (col.type === 'date') return String(value).slice(0, 10)
  if (col.type === 'datetime') return String(value).slice(0, 19)
  return String(value)
}

// Client-side check before sending, so obvious mistakes don't need a round trip.
export function validate(col, raw) {
  const text = raw.trim()
  if (text === '') return col.nullable ? null : 'Required'
  if (col.type === 'int' && !/^-?\d+$/.test(text)) return 'Must be a whole number'
  if (col.type === 'float' && !Number.isFinite(Number(text))) return 'Must be a number'
  if (col.type === 'blob' && !/^([0-9a-fA-F]{2})*$/.test(text)) return 'Must be a hex string (even length)'
  return null
}

export function formatCell(col, value) {
  if (value === null || value === undefined) return null
  if (col.type === 'float' && /salary|price/i.test(col.label)) {
    return Number(value).toLocaleString(undefined, { style: 'currency', currency: 'USD' })
  }
  if (col.type === 'datetime') return String(value).replace('T', ' ')
  return String(value)
}
