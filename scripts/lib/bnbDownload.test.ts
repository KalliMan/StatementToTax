import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCsv, RETRY_DELAYS_MS } from './bnbDownload.ts';

const blocked = {
  status: 200,
  contentType: 'text/html; charset=UTF-8',
  text: "<html><body>This page can't be displayed.</body></html>",
};
const csv = { status: 200, contentType: 'application/csv', text: 'title\nheaders' };

describe('getCsv', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it("retries when BNB's firewall answers with an error page", async () => {
    const request = vi.fn().mockResolvedValueOnce(blocked).mockResolvedValueOnce(csv);
    const sleep = vi.fn().mockResolvedValue(undefined);
    await expect(getCsv('https://example.test', 'USD', { request, sleep })).resolves.toBe('title\nheaders');
    expect(sleep).toHaveBeenCalledExactlyOnceWith(RETRY_DELAYS_MS[0]);
  });

  it('gives up after the last retry and says what BNB sent', async () => {
    const request = vi.fn().mockResolvedValue(blocked);
    const sleep = vi.fn().mockResolvedValue(undefined);
    await expect(getCsv('https://example.test', 'USD', { request, sleep })).rejects.toThrow(
      "USD after 8 attempts: not a CSV (text/html; charset=UTF-8): This page can't be displayed.",
    );
  });
});
