import { Link } from 'react-router-dom'
import './NotFoundPage.css'

// Сторінка для неіснуючих адрес
export default function NotFoundPage() {
  return (
    <div className="container screen notfound">
      <p className="notfound-code">404</p>
      <h1 className="notfound-title">Page not found</h1>
      <p className="notfound-text">This page does not exist or has been moved.</p>
      <Link to="/" className="button button-primary">
        Back to home
      </Link>
    </div>
  )
}