import { useLanguageContext } from '../../contexts/language/useLanguageContext';

const REPOSITORY_URL = 'https://github.com/KalliMan/StatementToTax';

export function Footer() {
  const { m } = useLanguageContext();

  return (
    <footer className="footer">
      <a href="/nasoki/">{m.footer.guides}</a>
      <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer">
        {m.footer.source}
      </a>
      <span>{m.footer.license}</span>
    </footer>
  );
}
