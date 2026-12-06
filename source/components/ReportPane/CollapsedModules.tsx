import XIcon from 'octicons-plain-react/X';
import useCollapse from '../../hooks/useCollapse.ts';
import { toggleItem } from '../../lib/array-utility.ts';
import { Button } from '../Button.tsx';
import * as styles from './CollapsedModules.module.css';
import { ReportItem } from './ReportItem.tsx';

export default function CollapsedModules() {
  const [collapse, setCollapse] = useCollapse();

  if (collapse.length === 0) {
    return null;
  }

  return (
    <ReportItem
      open
      title="Collapsed modules"
      count={collapse.length}
      description="Shift-click modules in graph to expand/collapse"
    >
      <ul className={styles.list}>
        {collapse.map(name => (
          <li key={name} className={styles.item}>
            <button
              className={styles.remove}
              type="button"
              aria-label={`Remove ${name} from collapsed modules`}
              onClick={() => {
                setCollapse(toggleItem(collapse, name));
              }}
            >
              <XIcon />
            </button>
            <span>{name}</span>
          </li>
        ))}
      </ul>
      {collapse.length > 1 && (
        <Button
          className={styles.expandAll}
          onClick={() => {
            setCollapse([]);
          }}
        >
          Expand All
        </Button>
      )}
    </ReportItem>
  );
}
