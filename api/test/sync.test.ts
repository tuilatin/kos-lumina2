/**
 * Sync mapping & retry helper unit tests.
 * Spec: lumina-plan.md task #20
 *
 * Full Google Sheets sync + Prisma write integration tests are tracked as
 * follow-up — they need either a real Sheets API or a heavy mock layer.
 */
import { withRetry } from '../src/utils/retry';

describe('withRetry', () => {
  it('returns result on first success', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    const out = await withRetry(fn, { maxAttempts: 3, initialDelayMs: 1, label: 'unit' });
    expect(out).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries until success', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new Error('transient'))
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValue('finally');
    const out = await withRetry(fn, { maxAttempts: 3, initialDelayMs: 1, label: 'unit' });
    expect(out).toBe('finally');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('throws after maxAttempts', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('always fails'));
    await expect(
      withRetry(fn, { maxAttempts: 2, initialDelayMs: 1, label: 'unit' }),
    ).rejects.toThrow('always fails');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('bails immediately when shouldRetry returns false', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('non-retryable: invalid_grant'));
    await expect(
      withRetry(fn, {
        maxAttempts: 5,
        initialDelayMs: 1,
        label: 'unit',
        shouldRetry: (err) => !/invalid_grant/i.test(String(err)),
      }),
    ).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('parseDecimal / parseBoolean (from SyncMappings)', () => {
  // Note: parseDecimal strips commas as thousand separators (not decimal), and
  // parseBoolean returns `false` for empty/falsy strings (not null) — matching
  // legacy behavior captured by these tests.
  it('parseDecimal strips thousand-separator commas and parses', async () => {
    const { parseDecimal } = await import('../src/services/SyncMappings');
    expect(parseDecimal('1.5')).toBe(1.5);
    expect(parseDecimal('1,000.5')).toBe(1000.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('not a number')).toBeNull();
  });

  it('parseBoolean recognises truthy strings', async () => {
    const { parseBoolean } = await import('../src/services/SyncMappings');
    expect(parseBoolean('true')).toBe(true);
    expect(parseBoolean('TRUE')).toBe(true);
    expect(parseBoolean('1')).toBe(true);
    expect(parseBoolean('yes')).toBe(true);
    expect(parseBoolean('false')).toBe(false);
    expect(parseBoolean('0')).toBe(false);
    expect(parseBoolean('')).toBe(false);
  });
});
