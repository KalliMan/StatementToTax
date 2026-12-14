import { languages, type Language } from '../../contexts/language/LanguageActionTypes';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { config } from '../../config';
import { format } from '../../i18n/format';
import { SAFETY_PAGE_URL } from '../../lib/links';

// Language names are shown in their own language and are not translated.
const languageButtonLabels: Record<Language, string> = { bg: 'БГ', en: 'EN' };

export function Header() {
  const { lang, setLanguage, m } = useLanguageContext();

  return (
    <header className="header">
      <div className="header-brand">
        <svg className="header-logo" viewBox="0 0 34 34" aria-hidden="true">
          <rect width="34" height="34" rx="8" fill="var(--color-primary)" />
          <rect x="8" y="8" width="14" height="18" rx="2" fill="#ffffff" />
          <rect x="11" y="12" width="8" height="2" rx="1" fill="var(--color-primary)" />
          <rect x="11" y="16" width="6" height="2" rx="1" fill="var(--color-primary)" />
          <circle cx="24" cy="23" r="6" fill="#ffffff" />
          <path
            d="M21.3 23.2l1.9 1.9 3.6-3.8"
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="header-name">{m.app.name}</span>
        <span className="header-year">{format(m.app.taxYearLabel, { year: config.taxYear })}</span>
      </div>
      <div className="header-actions">
        <a className="privacy-badge" href={SAFETY_PAGE_URL}>
          <svg
            className="privacy-badge-icon"
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {m.app.privacyBadge}
        </a>
        <div className="lang-switch" role="group" aria-label={m.app.languageSwitchLabel}>
          {languages.map((code) => (
            <button
              key={code}
              type="button"
              className="lang-button"
              aria-pressed={lang === code}
              onClick={() => setLanguage(code)}
            >
              {languageButtonLabels[code]}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
