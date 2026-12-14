import type { UploadedFile } from '../../contexts/wizard/WizardActionTypes';
import accountStatementText from './data/example-account-statement.csv?raw';
import pnlText from './data/example-pnl.csv?raw';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The two bundled Revolut files with made-up trades, as if the user had uploaded them. */
export function exampleFiles(): UploadedFile[] {
  return [
    { id: crypto.randomUUID(), name: 'example-account-statement.csv', bytes: encode(accountStatementText) },
    { id: crypto.randomUUID(), name: 'example-pnl.csv', bytes: encode(pnlText) },
  ];
}
