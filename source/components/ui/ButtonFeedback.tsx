import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '../../lib/dom.ts';
import * as styles from './ButtonFeedback.module.css';

export type Feedback = { message: string; isError?: boolean };

// Feedback that clears itself after a few seconds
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

  return [feedback, setFeedback] as const;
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
