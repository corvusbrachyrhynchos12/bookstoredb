import { useState } from 'react'
import { api } from '../api'
import { invalidate } from '../lookup'
import { RESOURCES, toApiValue, toFormValue, validate, visibleColumns } from '../schema'
import ErrorBox from './ErrorBox'
import Modal from './Modal'
import RefSelect from './RefSelect'

const INPUT_PROPS = {
  int: { type: 'number', step: '1' },
  float: { type: 'number', step: 'any' },
  date: { type: 'date' },
  datetime: { type: 'datetime-local', step: '1' },
  str: { type: 'text' },
  blob: { type: 'text', className: 'mono', placeholder: 'hex, e.g. 9f86d081884c7d65', spellCheck: false },
}

// Create (row = null) or edit an existing row. Edits are sent as a PATCH of the changed fields only.
export default function RowForm({ resource, row, name: rowName, onClose, onSaved }) {
  const spec = RESOURCES[resource]
  const columns = visibleColumns(resource) // the database assigns the primary key
  const isEdit = row != null

  const [initial] = useState(() =>
    Object.fromEntries(columns.map(([name, col]) => [name, isEdit ? toFormValue(col, row[name]) : ''])),
  )
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [saving, setSaving] = useState(false)

  const set = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((e) => ({ ...e, [name]: null }))
  }

  async function submit() {
    const fieldErrors = {}
    for (const [name, col] of columns) {
      const err = validate(col, values[name])
      if (err) fieldErrors[name] = err
    }
    setErrors(fieldErrors)
    if (Object.values(fieldErrors).some(Boolean)) return

    const body = {}
    for (const [name, col] of columns) {
      if (isEdit) {
        if (values[name] !== initial[name]) body[name] = toApiValue(col, values[name])
      } else if (values[name].trim() !== '') {
        body[name] = toApiValue(col, values[name])
      }
    }
    if (isEdit && Object.keys(body).length === 0) {
      onClose()
      return
    }

    setSaving(true)
    setSubmitError(null)
    try {
      const saved = isEdit
        ? await api.update(resource, row[spec.pk], body)
        : await api.create(resource, body)
      invalidate()
      onSaved(saved)
    } catch (err) {
      setSubmitError(err)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isEdit ? `Edit ${rowName ?? spec.singular}` : `New ${spec.singular}`}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        {columns.map(([name, col]) => {
          const id = `field-${name}`
          const required = !col.nullable
          return (
            <div key={name} className="field">
              <label htmlFor={id}>
                {col.label}
                {required && <span className="required" aria-hidden> *</span>}
                {col.ref && <span className="hint"> → {RESOURCES[col.ref].label}</span>}
              </label>
              {col.ref ? (
                <RefSelect id={id} col={col} value={values[name]} invalid={!!errors[name]}
                  onChange={(v) => set(name, v)} />
              ) : (
                <input id={id} {...INPUT_PROPS[col.type]} value={values[name]}
                  required={required} aria-invalid={!!errors[name]}
                  onChange={(e) => set(name, e.target.value)} />
              )}
              {errors[name] && <span className="field-error">{errors[name]}</span>}
            </div>
          )
        })}
      </div>
      <ErrorBox error={submitError} />
    </Modal>
  )
}
