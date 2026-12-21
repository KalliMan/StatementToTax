import { useId } from 'react';
import {
  MAX_EMAIL_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  MIN_MESSAGE_LENGTH,
  type ContactFieldProblem,
} from '../../../workers/contact/src/contract';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { useContactForm } from './useContactForm';
import './contactForm.css';

export function ContactForm() {
  const { lang, m } = useLanguageContext();
  const { values, problems, status, setField, submit, reset } = useContactForm(lang);
  const id = useId();
  const t = m.contact;

  function problemText(problem: ContactFieldProblem, max: number): string {
    return format(t.fieldProblems[problem], { min: MIN_MESSAGE_LENGTH, max });
  }

  if (status.kind === 'sent') {
    return (
      <div className="contact-sent" role="status">
        <h2 className="card-title">{t.sentTitle}</h2>
        <p>{t.sentText}</p>
        <button type="button" className="button button-secondary" onClick={reset}>
          {t.sendAnother}
        </button>
      </div>
    );
  }

  const sending = status.kind === 'sending';

  return (
    <form className="contact-form" noValidate onSubmit={(event) => void submit(event)}>
      <div className="contact-field">
        <label htmlFor={`${id}-name`}>
          {t.nameLabel} <span className="contact-optional">{t.optional}</span>
        </label>
        <input
          id={`${id}-name`}
          type="text"
          autoComplete="name"
          maxLength={MAX_NAME_LENGTH}
          value={values.name}
          aria-invalid={problems.name !== undefined}
          aria-describedby={problems.name ? `${id}-name-problem` : undefined}
          onChange={(event) => setField('name', event.target.value)}
        />
        {problems.name ? (
          <p id={`${id}-name-problem`} className="contact-problem">
            {problemText(problems.name, MAX_NAME_LENGTH)}
          </p>
        ) : null}
      </div>

      <div className="contact-field">
        <label htmlFor={`${id}-email`}>
          {t.emailLabel} <span className="contact-optional">{t.optional}</span>
        </label>
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="email"
          maxLength={MAX_EMAIL_LENGTH}
          value={values.email}
          aria-invalid={problems.email !== undefined}
          aria-describedby={`${id}-email-hint${problems.email ? ` ${id}-email-problem` : ''}`}
          onChange={(event) => setField('email', event.target.value)}
        />
        <p id={`${id}-email-hint`} className="contact-hint">
          {t.emailHint}
        </p>
        {problems.email ? (
          <p id={`${id}-email-problem`} className="contact-problem">
            {problemText(problems.email, MAX_EMAIL_LENGTH)}
          </p>
        ) : null}
      </div>

      <div className="contact-field">
        <label htmlFor={`${id}-message`}>{t.messageLabel}</label>
        <p id={`${id}-warning`} className="contact-warning">
          {t.noFilesWarning}
        </p>
        <textarea
          id={`${id}-message`}
          rows={8}
          maxLength={MAX_MESSAGE_LENGTH}
          required
          value={values.message}
          aria-invalid={problems.message !== undefined}
          aria-describedby={`${id}-warning ${id}-counter${problems.message ? ` ${id}-message-problem` : ''}`}
          onChange={(event) => setField('message', event.target.value)}
        />
        <p id={`${id}-counter`} className="contact-hint contact-counter">
          {format(t.counter, { count: values.message.length, max: MAX_MESSAGE_LENGTH })}
        </p>
        {problems.message ? (
          <p id={`${id}-message-problem`} className="contact-problem">
            {problemText(problems.message, MAX_MESSAGE_LENGTH)}
          </p>
        ) : null}
      </div>

      {/* Honeypot: hidden from people and screen readers, so only bots fill it. The Worker drops such messages. */}
      <div className="contact-honeypot" aria-hidden="true">
        <label htmlFor={`${id}-website`}>{t.honeypotLabel}</label>
        <input
          id={`${id}-website`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(event) => setField('website', event.target.value)}
        />
      </div>

      {status.kind === 'failed' ? (
        <p className="contact-send-error" role="alert">
          {t.sendErrors[status.reason]}
        </p>
      ) : null}

      <button type="submit" className="button button-primary" disabled={sending}>
        {sending ? t.sending : t.submit}
      </button>
    </form>
  );
}
