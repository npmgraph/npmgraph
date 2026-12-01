import Bugsnag from '@bugsnag/js';
import HttpError from './HttpError.ts';

const apiKey = import.meta.env.BUGSNAG_KEY;

export const releaseStage =
  import.meta.env.NPMGRAPH_ENV ?? import.meta.env.VERCEL_ENV ?? 'development';
export const appVersion =
  import.meta.env.NPMGRAPH_COMMIT_SHA ??
  import.meta.env.VERCEL_GIT_COMMIT_SHA ??
  'none';

if (apiKey) {
  Bugsnag.start({
    appVersion,
    apiKey,
    releaseStage,
    enabledReleaseStages: ['production', 'preview'],
    onError(event) {
      // Don't report HttpErrors since they're kind of expected from time to time
      const { originalError } = event;
      if (
        originalError instanceof HttpError ||
        (originalError instanceof Error &&
          originalError.cause instanceof HttpError)
      ) {
        return false;
      }

      const message = event.errors[0]?.errorMessage ?? '';
      const exclude = [
        'Failed to fetch dynamically imported module',
        'Unable to preload CSS',
      ];
      // Stale chunks after a deploy; handled by reload in index.tsx
      return exclude.every(item => !message.includes(item));
    },
  });
}
