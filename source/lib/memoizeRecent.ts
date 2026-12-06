import pMemoize from 'p-memoize';

/** Remember the results of the most recent calls, using the first argument as the key. Meant for slow, pure async functions like the graph layout. Rejections are not remembered. */
export default function memoizeRecent<
  Args extends [string, ...unknown[]],
  Result,
>(callback: (...args: Args) => Promise<Result>, limit = 5) {
  if (limit < 1) {
    throw new RangeError('limit must be at least 1');
  }

  const cache = new Map<string, Awaited<Result>>();

  return pMemoize(callback, {
    cache: {
      has: key => cache.has(key),
      get(key) {
        // Insert it again so the least recently used key is always the first one
        const value = cache.get(key)!;
        cache.delete(key);
        cache.set(key, value);
        return value;
      },
      set(key, value) {
        cache.set(key, value);
        if (cache.size > limit) {
          cache.delete(cache.keys().next().value!);
        }
      },
    },
  });
}
