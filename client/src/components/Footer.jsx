import { Mail } from 'lucide-react'
import './Footer.css'

const EMAIL = 'nadia.ma239@gmail.com'
const GITHUB_USER = 'haspwei'
const GITHUB_URL = `https://github.com/${GITHUB_USER}`
const IGDB_URL = 'https://www.igdb.com'

// Іконка GitHub зроблена окремо, бо бренд-іконки не завжди є в наборі lucide
function GithubIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  )
}

// Підвал однаковий для всіх ролей і не містить внутрішніх посилань.
// Займає всю ширину з тими самими бічними відступами, що й шапка.
// Пошта показана текстом: на пристроях без налаштованого поштового клієнта
// посилання mailto нічого не відкриває
export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-about">
          <p className="footer-brand">
            <span className="footer-logo-icon" aria-hidden="true"></span>
            Midnight Games
          </p>
          <p className="footer-text">Your personal game library, all in one place.</p>
        </div>

        <div className="footer-links">
          <div className="footer-col">
            <h2 className="footer-heading">Contact</h2>
            <ul className="footer-list">
              <li>
                <span className="footer-item">
                  <Mail className="footer-icon" aria-hidden="true" />
                  {EMAIL}
                </span>
              </li>
              <li>
                <a
                  className="footer-item footer-link"
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <GithubIcon className="footer-icon" />
                  github.com/{GITHUB_USER}
                </a>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h2 className="footer-heading">Data</h2>
            <p className="footer-text">
              Game data powered by{' '}
              <a
                className="footer-inline-link"
                href={IGDB_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                IGDB
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}