import { useMemo, useState } from 'react';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { formatAmount } from '../../lib/formatNumber';
import { FormIllustration } from './illustrations/FormIllustration';
import { buildBeforeStart } from './beforeStartItems';
import type { OkCalcResult, ResultSection } from '../../lib/resultSections';

interface BeforeYouStartProps {
  result: OkCalcResult;
  sections: ResultSection[]; // the visible sections
}

/** What to check or tick when the return is opened in the NAP portal. The ticks are not saved anywhere. */
export function BeforeYouStart({ result, sections }: BeforeYouStartProps) {
  const { lang, m } = useLanguageContext();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({}); // illustrations that are open
  const items = useMemo(() => buildBeforeStart(result, sections, config.taxYear, m), [result, sections, m]);

  return (
    <details className="before-start" open>
      <summary className="before-start-title">{m.beforeStart.title}</summary>
      <p className="before-start-lead">{m.beforeStart.lead}</p>
      <ul className="before-start-list">
        {items.map(({ id, params, illustration, illustrationRows }) => {
          const values =
            params.amount === undefined ? params : { ...params, amount: formatAmount(params.amount, lang) };
          return (
            <li key={id} className={`before-start-item${ticked[id] ? ' is-ticked' : ''}`}>
              <label>
                <input
                  type="checkbox"
                  checked={ticked[id] === true}
                  onChange={() => setTicked((prev) => ({ ...prev, [id]: !prev[id] }))}
                />
                <span>{format(m.beforeStart.items[id], values)}</span>
              </label>
              {illustration ? (
                <div className="before-start-illustration">
                  <button
                    type="button"
                    className="before-start-toggle"
                    aria-expanded={shown[id] === true}
                    aria-controls={`illustration-${id}`}
                    onClick={() => setShown((prev) => ({ ...prev, [id]: !prev[id] }))}
                  >
                    {shown[id] ? m.illustrations.hide : m.illustrations.show}
                  </button>
                  {shown[id] ? (
                    <div id={`illustration-${id}`}>
                      <FormIllustration kind={illustration} rows={illustrationRows} row7={params.row7} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
