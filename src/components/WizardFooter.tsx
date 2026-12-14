import type { ReactNode } from 'react';
import { useLanguageContext } from '../contexts/language/useLanguageContext';
import './components.css';

export interface WizardFooterProps {
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string; // default: the "Next" text
  nextDisabled?: boolean;
  extra?: ReactNode; // e.g. a "Start over" button, shown before the Next button
}

/** Back and Next buttons at the bottom of a step. */
export function WizardFooter({ onBack, onNext, nextLabel, nextDisabled, extra }: WizardFooterProps) {
  const { m } = useLanguageContext();

  return (
    <div className="wizard-footer">
      <div>
        {onBack ? (
          <button type="button" className="button button-secondary" onClick={onBack}>
            {m.nav.back}
          </button>
        ) : null}
      </div>
      <div className="wizard-footer-right">
        {extra}
        {onNext ? (
          <button type="button" className="button button-primary" disabled={nextDisabled} onClick={onNext}>
            {nextLabel ?? m.nav.next}
          </button>
        ) : null}
      </div>
    </div>
  );
}
