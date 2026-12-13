import { WizardFooter } from '../../components/WizardFooter';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { canAdvance } from '../../contexts/wizard/WizardReducer';
import { format } from '../../i18n/format';
import './brokerPick.css';

const ISSUES_URL = 'https://github.com/KalliMan/StatementToTax/issues/new';

// Revolut is the only reader so far; E*Trade arrives in step 4 and manual entry in step 5.
const brokerCards = [
  { id: 'revolut', available: true },
  { id: 'etrade', available: false },
  { id: 'manual', available: false },
] as const;

export function BrokerPickStep() {
  const { m } = useLanguageContext();
  const { state, toggleBroker, goToStep } = useWizardContext();
  const limit = config.freeTierBrokerLimit;
  const limitReached = limit !== null && state.brokers.length >= limit;
  const showRevolutHowTo = state.brokers.includes('revolut');

  return (
    <section className="broker-pick" aria-labelledby="broker-pick-title">
      <h2 id="broker-pick-title" className="step-title">
        {m.brokerPick.title}
      </h2>
      <p className="step-lead">{m.brokerPick.lead}</p>

      <div className="broker-cards">
        {brokerCards.map((card) => {
          const selected = state.brokers.includes(card.id);
          const blockedByLimit = card.available && !selected && limitReached;
          const disabled = !card.available || blockedByLimit;
          return (
            <button
              key={card.id}
              type="button"
              className={`broker-card${selected ? ' is-selected' : ''}`}
              aria-pressed={card.available ? selected : undefined}
              disabled={disabled}
              onClick={() => toggleBroker(card.id)}
            >
              <span className="broker-card-name">{m.brokers[card.id].name}</span>
              <span className="broker-card-files">{m.brokers[card.id].files}</span>
              <span className="broker-card-status">
                {!card.available
                  ? m.brokerPick.soon
                  : blockedByLimit
                    ? format(m.brokerPick.limitReached, { limit: limit ?? 0 })
                    : selected
                      ? m.brokerPick.selected
                      : m.brokerPick.select}
              </span>
            </button>
          );
        })}
      </div>

      <p className="broker-more">
        {m.brokerPick.comingBrokers}
        <br />
        {m.brokerPick.otherBroker}{' '}
        <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
          {m.brokerPick.tellUs}
        </a>
      </p>

      {showRevolutHowTo ? (
        <div className="how-to">
          <h3 className="how-to-title">
            {format(m.brokerPick.howToTitle, { broker: m.brokers.revolut.name })}
          </h3>
          <ol className="how-to-list">
            {m.brokers.revolut.howTo.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ol>
        </div>
      ) : null}

      <WizardFooter onNext={() => goToStep(2)} nextDisabled={!canAdvance(state)} />
    </section>
  );
}
