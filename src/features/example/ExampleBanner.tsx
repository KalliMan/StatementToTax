import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useExample } from './useExample';
import './example.css';

/** Says that the numbers on screen are made up, and lets the user leave the example. */
export function ExampleBanner() {
  const { m } = useLanguageContext();
  const { leave } = useExample();

  return (
    <div className="example-banner" role="note">
      <p className="example-banner-text">{m.example.banner}</p>
      <button type="button" className="button button-secondary" onClick={leave}>
        {m.example.leave}
      </button>
    </div>
  );
}
