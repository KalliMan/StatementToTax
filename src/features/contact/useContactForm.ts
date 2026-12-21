import { useState, type FormEvent } from 'react';
import {
  validateContactRequest,
  type ContactField,
  type ContactFieldProblem,
} from '../../../workers/contact/src/contract';
import type { Language } from '../../contexts/language/LanguageActionTypes';
import { sendContactMessage, type SendFailure } from './sendContactMessage';

export type ContactStatus =
  { kind: 'editing' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; reason: SendFailure };

export interface ContactFormValues {
  name: string;
  email: string;
  message: string;
  website: string;
}

const EMPTY: ContactFormValues = { name: '', email: '', message: '', website: '' };

/** The contact form's state: the fields, their problems (shown after the first send attempt) and the send status. */
export function useContactForm(lang: Language) {
  const [values, setValues] = useState<ContactFormValues>(EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<ContactStatus>({ kind: 'editing' });

  const problems: Partial<Record<ContactField, ContactFieldProblem>> = submitted
    ? validateContactRequest(values)
    : {};

  function setField(field: keyof ContactFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (status.kind === 'failed') setStatus({ kind: 'editing' });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status.kind === 'sending') return;
    setSubmitted(true);
    if (Object.keys(validateContactRequest(values)).length > 0) return;

    setStatus({ kind: 'sending' });
    const failure = await sendContactMessage({
      name: values.name.trim(),
      email: values.email.trim(),
      message: values.message.trim(),
      website: values.website,
      lang,
    });
    setStatus(failure === null ? { kind: 'sent' } : { kind: 'failed', reason: failure });
  }

  function reset() {
    setValues(EMPTY);
    setSubmitted(false);
    setStatus({ kind: 'editing' });
  }

  return { values, problems, status, setField, submit, reset };
}
