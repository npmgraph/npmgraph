import type { InputHTMLAttributes } from 'react';
import { cn } from '../../lib/dom.ts';
import * as styles from './Switch.module.css';

export function Switch({
  onChange,
  children,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'type'> & {
  onChange: (isChecked: boolean) => void;
}) {
  return (
    <label className={cn(styles.switch, className)}>
      <input
        {...props}
        type="checkbox"
        role="switch"
        className={styles.input}
        onChange={event => {
          onChange(event.currentTarget.checked);
        }}
      />
      {children}
    </label>
  );
}
