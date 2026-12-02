import type { FallbackProps } from 'react-error-boundary';
import { Button } from './Button.tsx';
import * as styles from './ErrorFallback.module.css';

// Shown in place of a region that crashed, so the rest of the app keeps working
export default function ErrorFallback({
  error,
  resetErrorBoundary,
}: FallbackProps) {
  return (
    <div className={styles.root} role="alert">
      <h2>Something went wrong</h2>
      <pre>{error instanceof Error ? error.message : String(error)}</pre>
      <Button selected onClick={resetErrorBoundary}>
        Try again
      </Button>
    </div>
  );
}
