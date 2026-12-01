import pMemoize from 'p-memoize';
import fetchOk from './fetchOk.ts';
import type LoadActivity from './LoadActivity.ts';

type FetchInit = RequestInit & { silent?: boolean; timeout?: number };

let activity: LoadActivity;
export function setActivityForRequestCache(act: LoadActivity) {
  activity = act;
}

async function request(
  input: URL | string,
  init: FetchInit | undefined,
): Promise<unknown> {
  const url = String(input);
  init = { ...init };

  if (init.timeout) {
    if (init.signal) {
      throw new Error('Cannot use timeout with signal');
    }

    // Abort request after `timeout`, while also respecting user-supplied `signal`
    init.signal = AbortSignal?.timeout(init.timeout);
  }

  const send = async () => {
    try {
      const response = await fetchOk(input, init);
      return (await response.json()) as unknown;
    } catch (error) {
      throw new Error(`Failed to get ${url}`, { cause: error });
    }
  };

  return init.silent
    ? send()
    : (activity?.run(`Fetching ${decodeURIComponent(url)}`, send) ?? send());
}

// Shares in-flight and finished requests. Failures are settled so they're cached too, not retried
const settledRequest = pMemoize(
  async (input: URL | string, init: FetchInit | undefined) => {
    const [result] = await Promise.allSettled([request(input, init)]);
    return result;
  },
  { cacheKey: ([input, init]) => `${input} ${JSON.stringify(init)}` },
);

// `fetch()` wrapper that returns parsed JSON and caches requests
export default async function fetchJson<T>(
  input: URL | string,
  init?: FetchInit,
): Promise<T> {
  // Requests with a signal aren't shared: aborting one would fail whoever gets it next
  if (init?.signal) {
    return request(input, init) as Promise<T>;
  }

  const result = await settledRequest(input, init);
  if (result.status === 'rejected') {
    throw result.reason as Error;
  }

  return result.value as T;
}
