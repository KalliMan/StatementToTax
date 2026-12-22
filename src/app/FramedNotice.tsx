import { useLanguageContext } from '../contexts/language/useLanguageContext';

/** Shown instead of the page when another site has put it in a frame: only a link to open it on its own. */
export function FramedNotice() {
  const { m } = useLanguageContext();
  return (
    <main className="main">
      <p>{m.framed.text}</p>
      <p>
        <a href={window.location.href} target="_blank" rel="noopener">
          {m.framed.open}
        </a>
      </p>
    </main>
  );
}
