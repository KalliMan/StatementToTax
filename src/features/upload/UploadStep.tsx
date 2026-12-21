import { useState, type ChangeEvent, type DragEvent } from 'react';
import { brokerById } from '../../brokers/registry';
import { IssueList } from '../../components/IssueList';
import { WizardFooter } from '../../components/WizardFooter';
import { ManualEntryPanel } from '../manualEntry/ManualEntryPanel';
import { format } from '../../i18n/format';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { canAdvance } from '../../contexts/wizard/WizardReducer';
import { config } from '../../config';
import { HistoryStartField } from './HistoryStartField';
import { useUploadedFiles } from './useUploadedFiles';
import './upload.css';

const fileBrokerIds = ['revolut', 'etrade', 'trading212', 'ibkr', 'binance', 'kucoin'] as const;

export function UploadStep() {
  const { m } = useLanguageContext();
  const { state, goToStep } = useWizardContext();
  const { rows, issues, readError, add, remove } = useUploadedFiles();
  // Brokers that let the user set a date before which their rows are ignored (see HistoryStartField).
  const startDateBrokers = state.brokers.filter((id) => brokerById(id)?.supportsStartDate === true);
  // Download instructions for the chosen brokers that have a file export (manual entry has none).
  const howToBrokers = fileBrokerIds.filter((id) => state.brokers.includes(id));
  // Chosen brokers whose reader has not yet been checked on real files (see config.demoBrokers).
  const demoBrokers = howToBrokers.filter((id) => config.demoBrokers.includes(id));
  const [dragging, setDragging] = useState(false);
  const [manualOpened, setManualOpened] = useState(false);
  // Open when the user asked for it, picked manual entry in step 1, or already has entries (coming back to this step).
  const showManual = manualOpened || state.brokers.includes('manual') || state.manualEntries.length > 0;

  const onChoose = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    void add(Array.from(input.files ?? []));
    input.value = ''; // the same file can be chosen again after it was removed
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void add(Array.from(event.dataTransfer.files));
  };

  return (
    <section className="upload" aria-labelledby="upload-title">
      <h2 id="upload-title" className="step-title">
        {m.upload.title}
      </h2>
      <p className="step-lead">{m.upload.lead}</p>

      <div className="history-notice" role="note">
        <h3 className="how-to-title">{m.upload.historyTitle}</h3>
        <p className="history-notice-text">{m.upload.historyText}</p>
      </div>

      {demoBrokers.map((id) => (
        <div key={id} className="history-notice demo-notice" role="note">
          <h3 className="how-to-title">{format(m.upload.demoTitle, { broker: m.brokers[id].name })}</h3>
          <p className="history-notice-text">{format(m.upload.demoText, { broker: m.brokers[id].name })}</p>
        </div>
      ))}

      {howToBrokers.map((id) => (
        <div key={id} className="how-to">
          <h3 className="how-to-title">{format(m.upload.howToTitle, { broker: m.brokers[id].name })}</h3>
          <ol className="how-to-list">
            {m.brokers[id].howTo.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ol>
        </div>
      ))}

      <div
        className={`dropzone${dragging ? ' is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <p className="dropzone-title">{m.upload.dropHere}</p>
        <p className="dropzone-or">
          {m.upload.or}{' '}
          <label className="dropzone-choose">
            {m.upload.choose}
            <input
              type="file"
              className="visually-hidden"
              multiple
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={onChoose}
            />
          </label>
        </p>
        <p className="dropzone-formats">{m.upload.formats}</p>
      </div>

      {readError ? (
        <p className="upload-error" role="alert">
          {readError}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <ul className="file-list">
          {rows.map((row) => (
            <li key={row.id} className={`file-row file-row-${row.status}`}>
              <div className="file-row-main">
                <span className="file-row-name">{row.name}</span>
                {row.status !== 'pending' ? (
                  <span className={`file-status file-status-${row.status}`}>
                    {m.upload.status[row.status]}
                  </span>
                ) : null}
                {row.detail ? <span className="file-row-detail">{row.detail}</span> : null}
              </div>
              <button type="button" className="file-remove" onClick={() => remove(row.id)}>
                {m.upload.remove}
                <span className="visually-hidden"> {row.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {startDateBrokers.map((id) => (
        <HistoryStartField key={id} brokerId={id} brokerName={m.brokers[id as keyof typeof m.brokers].name} />
      ))}

      <IssueList issues={issues} />

      {showManual ? (
        <ManualEntryPanel />
      ) : (
        <button
          type="button"
          className="button button-secondary manual-open"
          onClick={() => setManualOpened(true)}
        >
          {m.manualEntry.open}
        </button>
      )}

      <WizardFooter onBack={() => goToStep(1)} onNext={() => goToStep(3)} nextDisabled={!canAdvance(state)} />
    </section>
  );
}
