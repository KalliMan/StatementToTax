import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useWarnBeforeLeave } from './useWarnBeforeLeave';

const leave = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('useWarnBeforeLeave', () => {
  it('asks only while there is work to lose', () => {
    const { rerender, unmount } = renderHook((hasWork: boolean) => useWarnBeforeLeave(hasWork), {
      initialProps: false,
    });
    expect(leave()).toBe(false);
    rerender(true);
    expect(leave()).toBe(true);
    rerender(false);
    expect(leave()).toBe(false);
    rerender(true);
    unmount();
    expect(leave()).toBe(false);
  });
});
