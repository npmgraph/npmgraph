import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { cn } from '../../lib/dom.ts';
import * as styles from './ButtonFeedback.module.css';

export type Feedback = { message: string; isError?: boolean };

// Feedback that clears itself after a few seconds. `run` shows the message the
// callback returns, or the error it throws (or `failure`, if given)
export function useFeedback() {
  const [feedback, setFeedback] = useState<Feedback>();

  useEffect(() => {
    if (!feedback) {
      return;
    }

    const timeout = setTimeout(() => {
      setFeedback(undefined);
    }, 3000);
    return () => {
      clearTimeout(timeout);
    };
  }, [feedback]);

  // Called synchronously, so the callback still runs within a click's user activation
  const run = useCallback(
    async (callback: () => string | Promise<string>, failure?: string) => {
      setFeedback(undefined);
      try {
        setFeedback({ message: await callback() });
      } catch (error) {
        const message =
          failure ?? (error instanceof Error ? error.message : String(error));

        // Browsers refuse clipboard access to windows that lost focus; not an app error
        if (
          error instanceof DOMException &&
          error.name === 'NotAllowedError' &&
          !document.hasFocus()
        ) {
          setFeedback({
            message: `${message}. Keep this window focused and try again.`,
            isError: true,
          });
          return;
        }

        reportError(error);
        setFeedback({ message, isError: true });
      }
    },
    [],
  );

  return [feedback, run] as const;
}

// Wraps a `ButtonGroup` and shows the feedback right above it
export function ButtonFeedback({
  feedback,
  children,
}: {
  feedback?: Feedback;
  children: ReactNode;
}) {
  return (
    <div className={styles.wrapper}>
      {feedback && (
        <div
          role="status"
          className={cn(styles.feedback, feedback.isError && styles.error)}
        >
          {feedback.message}
        </div>
      )}
      {children}
    </div>
  );
}
