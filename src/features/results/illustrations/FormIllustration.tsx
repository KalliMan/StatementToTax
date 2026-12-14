import { useLanguageContext } from '../../../contexts/language/useLanguageContext';
import { format } from '../../../i18n/format';
import type { Messages } from '../../../i18n/bg';
import { formatAmount } from '../../../lib/formatNumber';
import type { AppendixRow } from '../beforeStartItems';
import './illustrations.css';

export type IllustrationKind = 'mainPart3' | 'mainRow18' | 'app5Part2';

interface FormIllustrationProps {
  kind: IllustrationKind;
  rows?: AppendixRow[]; // mainPart3: the rows that carry an X
  row7?: string; // app5Part2: row 7 of Table 2, a 2-dp decimal string
}

const mainRowKeys = [
  'r1',
  'r2',
  'r3',
  'r4',
  'r5',
  'r6',
  'r7',
  'r8',
  'r9',
  'r10',
  'r11',
  'r12',
  'r13',
] as const;
const app5RowKeys = ['r1', 'r2', 'r3', 'r4'] as const;

/** A small drawing of the part of the paper form that a checklist item points at. The user's boxes are marked. */
export function FormIllustration({ kind, rows = [], row7 }: FormIllustrationProps) {
  const { lang, m } = useLanguageContext();
  const t: Messages['illustrations'] = m.illustrations;

  return (
    <figure className="illus">
      {kind === 'mainPart3' ? (
        <>
          <p className="illus-title">{t.mainTitle}</p>
          <p className="illus-note">{t.mainNote}</p>
          <table className="illus-table">
            <tbody>
              {mainRowKeys.map((key, index) => {
                const n = String(index + 1);
                const formRow: AppendixRow | null =
                  key === 'r5' ? '5' : key === 'r6' ? '6' : key === 'r8' ? '8' : key === 'r9' ? '9' : null;
                const marked = formRow !== null && rows.includes(formRow);
                return (
                  <tr key={key} className={marked ? 'is-marked' : 'is-dimmed'}>
                    <td className="illus-n">{n}</td>
                    <td>{t.mainRows[key]}</td>
                    <td className="illus-box">{marked ? 'Х' : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : null}

      {kind === 'mainRow18' ? (
        <table className="illus-table">
          <tbody>
            <tr className="is-marked">
              <td className="illus-n">18</td>
              <td>{t.row18}</td>
              <td className="illus-box illus-box-labelled">
                <span className="illus-box-label">{t.row18Box}</span>
              </td>
            </tr>
          </tbody>
        </table>
      ) : null}

      {kind === 'app5Part2' ? (
        <>
          <p className="illus-title">{t.app5Title}</p>
          <table className="illus-table">
            <tbody>
              {app5RowKeys.map((key, index) => {
                const first = key === 'r1';
                return (
                  <tr key={key} className={first ? 'is-marked' : 'is-dimmed'}>
                    <td className="illus-n">{index + 1}</td>
                    <td>{t.app5Rows[key]}</td>
                    <td className="illus-box illus-amount">
                      {first && row7 !== undefined ? formatAmount(row7, lang) : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {row7 !== undefined ? (
            <p className="illus-note">{format(t.app5Row1Note, { amount: formatAmount(row7, lang) })}</p>
          ) : null}
        </>
      ) : null}

      <figcaption className="illus-caption">{t.caption}</figcaption>
    </figure>
  );
}
