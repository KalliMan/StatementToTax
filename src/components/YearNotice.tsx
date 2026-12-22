import { config } from '../config';
import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { useYearOver } from '../contexts/wizard/useYearOver';
import { format } from '../i18n/format';
import './components.css';

/** Says that the numbers are preliminary while the tax year is not over. Renders nothing after it. */
export function YearNotice() {
  const { m } = useLanguageContext();
  const over = useYearOver();
  if (over) return null;
  const year = config.taxYear;
  return (
    <div className="year-notice" role="note">
      <h3 className="year-notice-title">{format(m.yearNotice.title, { year })}</h3>
      <p className="year-notice-text">{format(m.yearNotice.text, { year })}</p>
    </div>
  );
}
