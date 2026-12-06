export default function ErrorBox({ error }) {
  if (!error) return null
  return (
    <div className="error-box" role="alert">
      <strong>{error.message}</strong>
      {error.detail && <code>{error.detail}</code>}
    </div>
  )
}
