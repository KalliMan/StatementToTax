import { useLanguageContext } from '../contexts/language/useLanguageContext';
import type { Issue } from '../core/issues';
import { format } from '../i18n/format';
import type { Messages } from '../i18n/bg';
import { issueMessage } from '../lib/issueText';
import './components.css';

/** More warnings of one kind than this are shown as one, with the rest in a closed list. */
const GROUP_ABOVE = 3;

/** Warnings with the same code, in the place of the first one. Blocking issues are never grouped. */
function groupIssues(issues: Issue[]): Issue[][] {
  const groups = new Map<string, Issue[]>();
  issues.forEach((issue, index) => {
    const key = issue.severity === 'warning' ? issue.code : `blocking-${index}`;
    const group = groups.get(key);
    if (group) group.push(issue);
    else groups.set(key, [issue]);
  });
  return [...groups.values()].flatMap((group) =>
    group.length > GROUP_ABOVE ? [group] : group.map((issue) => [issue]),
  );
}

function IssueText({ issue, m }: { issue: Issue; m: Messages }) {
  const { source } = issue;
  return (
    <>
      <p className="issue-message">{issueMessage(issue, m)}</p>
      {source && source.broker === 'manual' && source.row > 0 ? (
        <p className="issue-where">{format(m.check.whereManual, { row: source.row })}</p>
      ) : source && source.file !== '' && source.row > 0 ? (
        <p className="issue-where">{format(m.check.where, { file: source.file, row: source.row })}</p>
      ) : null}
    </>
  );
}

/** Issues (blocking or warnings) with the file and row each one comes from. */
export function IssueList({ issues }: { issues: Issue[] }) {
  const { m } = useLanguageContext();
  if (issues.length === 0) return null;

  return (
    <ul className="issue-list">
      {groupIssues(issues).map((group, index) => {
        const first = group[0]!;
        return (
          <li key={index} className={`issue issue-${first.severity}`}>
            <IssueText issue={first} m={m} />
            {group.length > 1 ? (
              <details className="issue-group">
                <summary>{format(m.check.similarWarnings, { count: group.length - 1 })}</summary>
                <ul>
                  {group.slice(1).map((issue, i) => (
                    <li key={i}>
                      <IssueText issue={issue} m={m} />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
