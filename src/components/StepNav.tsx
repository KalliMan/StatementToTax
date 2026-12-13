import { useLanguageContext } from '../contexts/language/useLanguageContext';
import type { WizardStep } from '../contexts/wizard/WizardActionTypes';
import { useWizardContext } from '../contexts/wizard/useWizardContext';
import './components.css';

const steps: readonly { step: WizardStep; labelKey: 'broker' | 'files' | 'check' | 'results' }[] = [
  { step: 1, labelKey: 'broker' },
  { step: 2, labelKey: 'files' },
  { step: 3, labelKey: 'check' },
  { step: 4, labelKey: 'results' },
];

export function StepNav() {
  const { m } = useLanguageContext();
  const { state, goToStep } = useWizardContext();

  return (
    <nav className="step-nav" aria-label={m.steps.navLabel}>
      <ol className="step-nav-list">
        {steps.map(({ step, labelKey }) => {
          const current = state.step === step;
          const reachable = step <= state.maxReachedStep;
          const done = step < state.step;
          return (
            <li key={step} className="step-nav-item">
              <button
                type="button"
                className={`step-nav-button${current ? ' is-current' : ''}${done ? ' is-done' : ''}`}
                aria-current={current ? 'step' : undefined}
                disabled={!reachable}
                onClick={() => goToStep(step)}
              >
                <span className="step-nav-number" aria-hidden="true">
                  {done ? '✓' : step}
                </span>
                <span className="step-nav-label">{m.steps[labelKey]}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
