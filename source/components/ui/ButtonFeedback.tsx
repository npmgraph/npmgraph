import { useCallback, useEffect, useState, type ReactNode } from 'react';
import * as styles from './ButtonFeedback.module.css';

// Feedback that clears itself after a few seconds. `run` shows the message the
// callback returns, or the message of the error it throws
export function useFeedback() {
  const [feedback, setFeedback] = useState<string>();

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
      setFeedback(await callback());
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : String(error));
    }
  }, []);

  return [feedback, run] as const;
}

// Wraps a `ButtonGroup` and shows the feedback right above it
export function ButtonFeedback({
  feedback,
  children,
}: {
  feedback?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.wrapper}>
      {feedback && (
        <div role="status" className={styles.feedback}>
          {feedback}
        </div>
      )}
      {children}
    </div>
  );
}
