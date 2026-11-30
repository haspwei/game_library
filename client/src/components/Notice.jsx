import './Notice.css'

// Область для повідомлень завжди є на сторінці, тому читалки екрана
// озвучують текст, щойно він з'являється
export default function Notice({ text }) {
  return (
    <div className="notice-area" role="status" aria-live="polite">
      {text && <p className="notice">{text}</p>}
    </div>
  )
}