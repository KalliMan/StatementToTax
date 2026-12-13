import { useI18n } from './i18n/context';
import { Header } from './ui/Header';

export default function App() {
  const { m } = useI18n();

  return (
    <>
      <Header />
      <main className="main">
        <div className="card">
          <h1 className="card-title">{m.home.title}</h1>
          <p className="card-lead">{m.home.lead}</p>
          <p>{m.home.comingSoon}</p>
          <p className="disclaimer">{m.home.disclaimer}</p>
        </div>
      </main>
    </>
  );
}
