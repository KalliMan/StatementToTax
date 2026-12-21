import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { ContactCard } from '../features/contact/ContactCard';
import { Footer } from './layout/Footer';
import { Header } from './layout/Header';
import './layout/layout.css';

/** The contact page at /contact/ (its own HTML entry, contact/index.html). See docs/plans/step-16-contact-form.md. */
export function ContactPage() {
  const { m } = useLanguageContext();

  return (
    <>
      <Header />
      <main className="main">
        <div className="wizard">
          <a className="contact-page-back" href="/">
            {m.contact.backToTool}
          </a>
          <div className="hero">
            <h1 className="hero-title">{m.contact.pageTitle}</h1>
            <p className="hero-lead">{m.contact.lead}</p>
          </div>
          <ContactCard />
        </div>
      </main>
      <Footer />
    </>
  );
}
