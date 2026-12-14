import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { GUIDES_PAGE_URL, SAFETY_PAGE_URL } from '../../lib/links';
import { availableBrokerIds } from './brokerCards';

/**
 * Who the site is for, what it produces and why it is safe, at the top of the first step. The step tabs
 * above already show how it works.
 * The broker names come from the broker cards, so adding a broker there updates this text too.
 */
export function SiteIntro() {
  const { lang, m } = useLanguageContext();
  const brokers = new Intl.ListFormat(lang, { type: 'disjunction' }).format(
    availableBrokerIds.map((id) => m.brokers[id].name),
  );

  return (
    <ul className="site-intro" aria-label={m.intro.label}>
      <li className="site-intro-item">
        <strong className="site-intro-term">{m.intro.whoTitle}</strong> {format(m.intro.whoText, { brokers })}
      </li>
      <li className="site-intro-item">
        <strong className="site-intro-term">{m.intro.whatTitle}</strong> {m.intro.whatText}
      </li>
      <li className="site-intro-item">
        <strong className="site-intro-term">{m.intro.safeTitle}</strong> {m.intro.safeText}{' '}
        <a href={SAFETY_PAGE_URL}>{m.intro.safeLink}</a>
        {' · '}
        <a href={GUIDES_PAGE_URL}>{m.intro.guidesLink}</a>
      </li>
    </ul>
  );
}
