import { describe, expect, it, vi } from 'vitest';
import memoizeRecent from './memoizeRecent.ts';

describe('memoizeRecent', () => {
  it('calls the function once per key', async () => {
    const fn = vi.fn(async (key: string) => ({ key }));
    const memoized = memoizeRecent(fn);

    expect(await memoized('a')).toBe(await memoized('a'));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('only uses the first argument as the key', async () => {
    const fn = vi.fn(async (key: string, extra: number) => `${key}${extra}`);
    const memoized = memoizeRecent(fn);

    expect(await memoized('a', 1)).toBe('a1');
    expect(await memoized('a', 2)).toBe('a1');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('forgets the least recently used key', async () => {
    const fn = vi.fn(async (key: string) => key);
    const memoized = memoizeRecent(fn, 2);

    await memoized('a');
    await memoized('b');
    await memoized('a');
    await memoized('c');
    expect(fn).toHaveBeenCalledTimes(3);

    await memoized('a');
    expect(fn).toHaveBeenCalledTimes(3);

    await memoized('b');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('does not remember rejections', async () => {
    const fn = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('Failed'))
      .mockResolvedValueOnce('ok');
    const memoized = memoizeRecent(fn);

    await expect(memoized('a')).rejects.toThrow('Failed');
    await expect(memoized('a')).resolves.toBe('ok');
  });
});
