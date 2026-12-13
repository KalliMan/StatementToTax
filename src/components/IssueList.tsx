import { useLanguageContext } from '../contexts/language/useLanguageContext';
import type { Issue } from '../core/issues';
import { format } from '../i18n/format';
import { issueMessage } from '../lib/issueText';
import './components.css';

/** Issues (blocking or warnings) with the file and row each one comes from. */
export function IssueList({ issues }: { issues: Issue[] }) {
  const { m } = useLanguageContext();
  if (issues.length === 0) return null;

  return (
    <ul className="issue-list">
      {issues.map((issue, index) => (
        <li key={index} className={`issue issue-${issue.severity}`}>
          <p className="issue-message">{issueMessage(issue, m)}</p>
          {issue.source && issue.source.broker === 'manual' && issue.source.row > 0 ? (
            <p className="issue-where">{format(m.check.whereManual, { row: issue.source.row })}</p>
          ) : issue.source && issue.source.file !== '' && issue.source.row > 0 ? (
            <p className="issue-where">
              {format(m.check.where, { file: issue.source.file, row: issue.source.row })}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
