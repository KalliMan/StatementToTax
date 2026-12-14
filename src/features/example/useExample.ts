import { useCallback } from 'react';
import { config } from '../../config';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { prepare } from '../../pipeline';
import { exampleFiles } from './exampleFiles';

/** Starting and leaving the made-up example. */
export function useExample() {
  const { loadExample, setPrepared, reset } = useWizardContext();

  /** The example takes the same path as real files: the reader recognises them, then the check step calculates. */
  const start = useCallback(() => {
    const files = exampleFiles();
    loadExample(files);
    setPrepared(
      prepare(
        files.map((f) => ({ name: f.name, bytes: f.bytes })),
        config.taxYear,
        [],
        {},
      ),
    );
  }, [loadExample, setPrepared]);

  const leave = useCallback(() => reset(), [reset]);

  return { start, leave };
}
