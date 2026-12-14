import { etrade } from './etrade';
import { revolut } from './revolut';
import type { BrokerModule } from './types';

export const brokerModules: readonly BrokerModule[] = [revolut, etrade];

export function brokerById(id: string): BrokerModule | undefined {
  return brokerModules.find((module) => module.id === id);
}
