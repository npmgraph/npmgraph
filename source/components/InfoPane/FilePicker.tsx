import { readFile } from '../../lib/read-file.ts';
import * as styles from './FilePicker.module.css';

function onSelect(event_: React.ChangeEvent<HTMLInputElement>) {
  const file = event_.target.files?.item(0);
  if (file) {
    void readFile(file);
  }

  // Reset field
  event_.target.value = '';
}

export default function FilePicker({ label }: { label: string }) {
  return (
    <label className={styles.link}>
      {label}
      <input type="file" accept=".json" onChange={onSelect} />
    </label>
  );
}
