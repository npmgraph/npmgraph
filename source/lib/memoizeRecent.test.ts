import { describe, expect, it, vi } from 'vitest';
import memoizeRecent from './memoizeRecent.ts';

describe('memoizeRecent', () => {
  it('calls the function once per key', async () => {
    const callback = vi.fn(async (key: string) => ({ key }));
    const memoized = memoizeRecent(callback);

    expect(await memoized('a')).toBe(await memoized('a'));
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('only uses the first argument as the key', async () => {
    const callback = vi.fn(
      async (key: string, extra: number) => `${key}${extra}`,
    );
    const memoized = memoizeRecent(callback);

    expect(await memoized('a', 1)).toBe('a1');
    expect(await memoized('a', 2)).toBe('a1');
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('forgets the least recently used key', async () => {
    const callback = vi.fn(async (key: string) => key);
    const memoized = memoizeRecent(callback, 2);

    await memoized('a');
    await memoized('b');
    await memoized('a');
    await memoized('c');
    expect(callback).toHaveBeenCalledTimes(3);

    await memoized('a');
    expect(callback).toHaveBeenCalledTimes(3);

    await memoized('b');
    expect(callback).toHaveBeenCalledTimes(4);
  });

  it('does not remember rejections', async () => {
    const callback = vi
      .fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error('Failed'))
      .mockResolvedValueOnce('ok');
    const memoized = memoizeRecent(callback);

    await expect(memoized('a')).rejects.toThrow('Failed');
    await expect(memoized('a')).resolves.toBe('ok');
  });
});
