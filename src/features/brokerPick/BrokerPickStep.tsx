import { WizardFooter } from '../../components/WizardFooter';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { canAdvance } from '../../contexts/wizard/WizardReducer';
import { format } from '../../i18n/format';
import { useExample } from '../example/useExample';
import './brokerPick.css';

const ISSUES_URL = 'https://github.com/KalliMan/StatementToTax/issues/new';

// Manual entry needs no file, so it has no download steps.
const brokerCards = [
  { id: 'revolut', available: true },
  { id: 'etrade', available: true },
  { id: 'manual', available: true },
] as const;

const fileBrokerIds = ['revolut', 'etrade'] as const;

export function BrokerPickStep() {
  const { m } = useLanguageContext();
  const { state, toggleBroker, goToStep } = useWizardContext();
  const limit = config.freeTierBrokerLimit;
  // Manual entry is not a broker file: it never counts toward the limit.
  const limitReached = limit !== null && state.brokers.filter((id) => id !== 'manual').length >= limit;
  const { start: startExample } = useExample();
  const howToBrokers = fileBrokerIds.filter((id) => state.brokers.includes(id));

  return (
    <section className="broker-pick" aria-labelledby="broker-pick-title">
      <h2 id="broker-pick-title" className="step-title">
        {m.brokerPick.title}
      </h2>
      <p className="step-lead">{m.brokerPick.lead}</p>

      <div className="broker-cards">
        {brokerCards.map((card) => {
          const selected = state.brokers.includes(card.id);
          const blockedByLimit = card.id !== 'manual' && card.available && !selected && limitReached;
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

      <div className="example-start">
        <button type="button" className="button button-secondary" onClick={startExample}>
          {m.example.start}
        </button>
        <span className="example-start-hint">{m.example.startHint}</span>
      </div>

      <p className="broker-more">
        {m.brokerPick.comingBrokers}
        <br />
        {m.brokerPick.otherBroker}{' '}
        <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
          {m.brokerPick.tellUs}
        </a>
      </p>

      {howToBrokers.map((id) => (
        <div key={id} className="how-to">
          <h3 className="how-to-title">{format(m.brokerPick.howToTitle, { broker: m.brokers[id].name })}</h3>
          <ol className="how-to-list">
            {m.brokers[id].howTo.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ol>
        </div>
      ))}

      <WizardFooter onNext={() => goToStep(2)} nextDisabled={!canAdvance(state)} />
    </section>
  );
}
