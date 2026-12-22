import { describe, expect, it } from 'vitest';
import { isFramed } from './frame';

describe('isFramed', () => {
  it('is false for a top window and true when another window is the top', () => {
    const own = {};
    expect(isFramed({ self: own, top: own } as unknown as Window)).toBe(false);
    expect(isFramed({ self: own, top: {} } as unknown as Window)).toBe(true);
  });
});
