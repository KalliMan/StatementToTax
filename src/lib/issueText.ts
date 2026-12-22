import type { Issue } from '../core/issues';
import { format } from '../i18n/format';
import type { Messages } from '../i18n/bg';

/** The message of an issue in the interface language. Falls back to the code when a value for a placeholder is missing. */
export function issueMessage(issue: Issue, m: Messages): string {
  // A broker given by its id is shown by its name.
  const { broker } = issue.params;
  const params =
    broker !== undefined && broker in m.brokers
      ? { ...issue.params, broker: m.brokers[broker as keyof Messages['brokers']].name }
      : issue.params;
  try {
    return format(m.issues[issue.code], params);
  } catch {
    return issue.code;
  }
}
