// Mirrors RESOURCES in ../app.py. Column types decide which input each form field uses;
// `ref` points a foreign-key column at the resource it references.
export const RESOURCES = {
  books: {
    table: 'books',
    label: 'Books',
    singular: 'book',
    pk: 'id',
    pkGenerated: true,
    columns: {
      id: { type: 'str', nullable: false, label: 'ID' },
    },
  },
  branches: {
    table: 'branch',
    label: 'Branches',
    singular: 'branch',
    pk: 'branch_id',
    display: 'location_city',
    columns: {
      branch_id: { type: 'int', nullable: false, label: 'Branch ID' },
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
    pk: 'vendor_id',
    columns: {
      vendor_id: { type: 'int', nullable: false, label: 'Vendor ID' },
      contract_start: { type: 'date', nullable: true, label: 'Contract start' },
      contract_end: { type: 'date', nullable: true, label: 'Contract end' },
      contract_file_hash: { type: 'blob', nullable: true, label: 'Contract file hash' },
    },
  },
  employees: {
    table: 'employee',
    label: 'Employees',
    singular: 'employee',
    pk: 'employee_id',
    display: 'employee_name',
    columns: {
      employee_id: { type: 'int', nullable: false, label: 'Employee ID' },
      employee_name: { type: 'str', nullable: true, label: 'Name' },
      branch_id: { type: 'int', nullable: true, label: 'Branch', ref: 'branches' },
      phone_number: { type: 'int', nullable: true, label: 'Phone' },
      salary: { type: 'float', nullable: true, label: 'Salary' },
      start_date: { type: 'date', nullable: true, label: 'Start date' },
      position_id: { type: 'int', nullable: true, label: 'Position ID' },
      supervisor_id: { type: 'int', nullable: true, label: 'Supervisor', ref: 'employees' },
    },
  },
  products: {
    table: 'product',
    label: 'Products',
    singular: 'product',
    pk: 'product_serial',
    display: 'display_name',
    columns: {
      product_serial: { type: 'int', nullable: false, label: 'Serial' },
      display_name: { type: 'str', nullable: true, label: 'Name' },
      vendor_id: { type: 'int', nullable: false, label: 'Vendor', ref: 'vendors' },
      price: { type: 'float', nullable: false, label: 'Price' },
    },
  },
  'product-instances': {
    table: 'product_instance',
    label: 'Product instances',
    singular: 'product instance',
    pk: 'product_id',
    columns: {
      product_id: { type: 'int', nullable: false, label: 'Product ID' },
      stock_date: { type: 'date', nullable: true, label: 'Stock date' },
      branch_id: { type: 'int', nullable: true, label: 'Branch', ref: 'branches' },
      product_serial: { type: 'int', nullable: true, label: 'Product', ref: 'products' },
    },
  },
  purchases: {
    table: 'purchase',
    label: 'Purchases',
    singular: 'purchase',
    pk: 'purchase_id',
    columns: {
      purchase_id: { type: 'int', nullable: false, label: 'Purchase ID' },
      payment_type: { type: 'int', nullable: true, label: 'Payment type' },
      timestamp: { type: 'datetime', nullable: true, label: 'Timestamp' },
      cashier_id: { type: 'int', nullable: true, label: 'Cashier', ref: 'employees' },
      product_serial: { type: 'int', nullable: true, label: 'Product', ref: 'products' },
    },
  },
  transactions: {
    table: 'transaction',
    label: 'Transactions',
    singular: 'transaction',
    pk: 'transaction_number',
    columns: {
      transaction_number: { type: 'int', nullable: false, label: 'Transaction #' },
      purchase_id: { type: 'int', nullable: false, label: 'Purchase', ref: 'purchases' },
      product_id: { type: 'int', nullable: true, label: 'Product instance', ref: 'product-instances' },
    },
  },
}

export const DEFAULT_RESOURCE = 'branches'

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
