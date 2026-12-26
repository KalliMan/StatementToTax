import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// Every test runs as if the tax year 2026 is over, so that none depends on the day it runs. Tests of what is shown
// before that set another date. Without fake timers only Date is replaced.
beforeEach(() => {
  vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
});

afterEach(() => {
  cleanup();
  if (typeof window !== 'undefined') window.sessionStorage.clear(); // some tests run in plain Node
  vi.useRealTimers();
});
