import { useLanguageContext } from '../../contexts/language/useLanguageContext';

import { CONTACT_PAGE_URL, GUIDES_PAGE_URL, REPOSITORY_URL, SAFETY_PAGE_URL } from '../../lib/links';

export function Footer() {
  const { m } = useLanguageContext();

  return (
    <footer className="footer">
      <a href={SAFETY_PAGE_URL}>{m.footer.safety}</a>
      <a href={GUIDES_PAGE_URL}>{m.footer.guides}</a>
      <a href={CONTACT_PAGE_URL}>{m.footer.contact}</a>
      <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
        {m.footer.source}
      </a>
      <span>{m.footer.license}</span>
    </footer>
  );
}
