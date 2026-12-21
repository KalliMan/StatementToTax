import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { CONTACT_EMAIL, contactMailto } from '../../lib/links';
import { ContactForm } from './ContactForm';

/** The contact page's card: what happens to the message, the form, and the plain email address as an alternative. */
export function ContactCard() {
  const { m } = useLanguageContext();
  const t = m.contact;

  return (
    <div className="card">
      <section className="contact-privacy" aria-labelledby="contact-privacy-title">
        <h2 id="contact-privacy-title">{t.privacyTitle}</h2>
        <ul>
          {t.privacy.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <ContactForm />
      <p className="contact-alternative">
        {t.emailAlternative} <a href={contactMailto(t.mailtoSubject, t.mailtoBody)}>{CONTACT_EMAIL}</a>.
      </p>
    </div>
  );
}
