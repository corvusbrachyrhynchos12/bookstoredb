import { useEffect, useRef } from 'react'

// Native <dialog> gives us Escape-to-close, focus trapping and the backdrop for free.
export default function Modal({ title, onClose, children, footer, onSubmit }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <form
        method="dialog"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit?.()
        }}
      >
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="button small ghost" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        <footer className="modal-footer">{footer}</footer>
      </form>
    </dialog>
  )
}
