import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { cn } from '../../lib/dom.ts';
import * as styles from './ButtonFeedback.module.css';

type Feedback = { message: string; error?: unknown };

// Feedback that clears itself after a few seconds. `run` shows the message the
// callback returns, or the message of the error it throws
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
  const run = useCallback(async (callback: () => string | Promise<string>) => {
    setFeedback(undefined);
    try {
      setFeedback({ message: await callback() });
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : String(error),
        error,
      });
    }
  }, []);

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
          className={cn(
            styles.feedback,
            feedback.error !== undefined && styles.error,
          )}
        >
          {feedback.message}
        </div>
      )}
      {children}
    </div>
  );
}
