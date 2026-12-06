import { useEffect, type DependencyList } from 'react';
import { useErrorBoundary } from 'react-error-boundary';

/**
Like `useEffect`, but the callback is async and receives an `AbortSignal`
that is aborted when the effect is cleaned up (before the next run or on unmount).
Errors are sent to the nearest error boundary, unless the effect was already cleaned up.
*/
export default function useAsyncEffect(
  effect: (signal: AbortSignal) => Promise<void>,
  dependencies: DependencyList,
) {
  const { showBoundary } = useErrorBoundary();

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        await effect(controller.signal);
      } catch (error) {
        if (!controller.signal.aborted) {
          showBoundary(error);
        }
      }
    })();

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `deps` are the caller's
  }, dependencies);
}
