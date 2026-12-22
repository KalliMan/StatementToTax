import { config } from '../../config';
import { taxYearOver } from '../../lib/taxYear';
import { useWizardContext } from './useWizardContext';

/**
 * Whether the results can be final: the tax year is over. The made-up example counts as over, because its data is
 * not the user's.
 */
export function useYearOver(): boolean {
  const { state } = useWizardContext();
  return state.example || taxYearOver(config.taxYear);
}
