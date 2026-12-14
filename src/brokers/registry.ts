import { etrade } from './etrade';
import { revolut } from './revolut';
import { trading212 } from './trading212';
import type { BrokerModule } from './types';

export const brokerModules: readonly BrokerModule[] = [revolut, etrade, trading212];

export function brokerById(id: string): BrokerModule | undefined {
  return brokerModules.find((module) => module.id === id);
}
