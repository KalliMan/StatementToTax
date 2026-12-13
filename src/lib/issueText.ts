import type { Issue } from '../core/issues';
import { format } from '../i18n/format';
import type { Messages } from '../i18n/bg';

/** The message of an issue in the interface language. Falls back to the code when a value for a placeholder is missing. */
export function issueMessage(issue: Issue, m: Messages): string {
  try {
    return format(m.issues[issue.code], issue.params);
  } catch {
    return issue.code;
  }
}
