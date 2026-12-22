import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../app/AppProviders';
import type { Issue } from '../core/issues';
import { bg } from '../i18n/bg';
import { format } from '../i18n/format';
import { IssueList } from './IssueList';

const issues = (count: number, severity: Issue['severity']): Issue[] =>
  Array.from({ length: count }, (_unused, i) => ({
    severity,
    code: 'event-after-tax-year',
    params: { date: `2027-01-${String(i + 1).padStart(2, '0')}` },
    source: { broker: 'revolut', file: 'made-up.csv', row: i + 2 },
  }));

const renderList = (list: Issue[]) =>
  render(
    <AppProviders>
      <IssueList issues={list} />
    </AppProviders>,
  );

const topItems = () => document.querySelectorAll('.issue-list > li');

describe('IssueList', () => {
  it('folds many warnings of one kind into one and keeps every row', () => {
    renderList(issues(300, 'warning'));
    expect(topItems()).toHaveLength(1);
    expect(screen.getByText(format(bg.check.similarWarnings, { count: 299 }))).toBeInTheDocument();
    expect(document.querySelectorAll('.issue-where')).toHaveLength(300);
  });

  it('lists a few warnings one by one', () => {
    renderList(issues(3, 'warning'));
    expect(topItems()).toHaveLength(3);
    expect(document.querySelector('details')).toBeNull();
  });

  it('never groups blocking issues', () => {
    renderList(issues(5, 'blocking'));
    expect(topItems()).toHaveLength(5);
  });
});
