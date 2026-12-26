import { useScrollOnStepChange } from './useScrollOnStepChange';
import { useWarnBeforeLeave } from './useWarnBeforeLeave';
import { RestoredNotice } from '../components/RestoredNotice';
import { StepNav } from '../components/StepNav';
import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { useWizardContext } from '../contexts/wizard/useWizardContext';
import { BrokerPickStep } from '../features/brokerPick/BrokerPickStep';
import { CheckStep } from '../features/check/CheckStep';
import { ExampleBanner } from '../features/example/ExampleBanner';
import { ResultsStep } from '../features/results/ResultsStep';
import { UploadStep } from '../features/upload/UploadStep';
import { Footer } from './layout/Footer';
import { Header } from './layout/Header';
import './layout/layout.css';

export default function App() {
  const { m } = useLanguageContext();
  const { state } = useWizardContext();
  useScrollOnStepChange(state.step);
  // The made-up example can be loaded again with one click, so it is not work to lose.
  useWarnBeforeLeave((state.files.length > 0 && !state.example) || state.manualEntries.length > 0);

  return (
    <>
      <Header />
      <main className="main">
        <div className="wizard">
          <div className="hero">
            <h1 className="hero-title">{m.home.title}</h1>
            <p className="hero-lead">{m.home.lead}</p>
            <p className="hero-free">{m.home.free}</p>
          </div>
          <StepNav />
          <div className="card">
            {state.example && state.step >= 2 ? <ExampleBanner /> : null}
            {state.restored && state.step <= 2 ? <RestoredNotice /> : null}
            {state.step === 1 ? <BrokerPickStep /> : null}
            {state.step === 2 ? <UploadStep /> : null}
            {state.step === 3 ? <CheckStep /> : null}
            {state.step === 4 ? <ResultsStep /> : null}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
