import { readFile } from '../../lib/read-file.ts';
import * as styles from './FilePicker.module.css';

function onSelect(event: React.ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.item(0);
  if (file) {
    void readFile(file);
  }

  // Reset field
  event.target.value = '';
}

export default function FilePicker({ label }: { label: string }) {
  return (
    <label className={styles.link}>
      {label}
      <input type="file" accept=".json" onChange={onSelect} />
    </label>
  );
}
