import DownloadIcon from 'octicons-plain-react/Download';
import { Suspense, use } from 'react';
import usePromise from '../../hooks/usePromise.ts';
import { cn } from '../../lib/dom.ts';
import {
  formatWeeklyDownloads,
  getPopularityTier,
} from '../../lib/downloads-utility.ts';
import type { NpmDownloadsPoint } from '../../lib/fetch-types.ts';
import fetchJson from '../../lib/fetchJson.ts';
import type Module from '../../lib/Module.ts';
import * as styles from './ModuleDownloads.module.css';
import { Notice } from './ModuleNotices.tsx';

const METER_BAR_HEIGHTS = [4, 7, 10, 13, 16];

export function ModuleDownloads({ module }: { module: Module }) {
  return module.isLocal || module.isUnnamed ? null : (
    <RemoteModuleDownloads key={module.name} name={module.name} />
  );
}

async function loadDownloads(apiUrl: string) {
  try {
    return await fetchJson<NpmDownloadsPoint>(apiUrl, {
      silent: true,
      timeout: 5000,
    });
  } catch {
    // Handled by the consumer
    return undefined;
  }
}

function RemoteModuleDownloads({ name }: { name: string }) {
  const apiUrl = `https://api.npmjs.org/downloads/point/last-week/${encodeURIComponent(name)}`;
  const promise = usePromise(apiUrl, async () => loadDownloads(apiUrl));

  return (
    <Suspense fallback={null}>
      <Downloads promise={promise} />
    </Suspense>
  );
}

function Downloads({
  promise,
}: {
  promise: Promise<NpmDownloadsPoint | undefined>;
}) {
  const data = use(promise);

  if (typeof data?.downloads !== 'number') {
    return null;
  }

  const { downloads } = data;
  const tier = getPopularityTier(downloads);
  const formatted = formatWeeklyDownloads(downloads);
  const title = `${downloads.toLocaleString()} weekly downloads (${tier.label})`;

  return (
    <Notice icon={<DownloadIcon />} heading="Weekly downloads" title={title}>
      {formatted}
      <span className={styles.meter} aria-label={title} role="img">
        {METER_BAR_HEIGHTS.map((height, index) => (
          <span
            key={height}
            className={cn(
              styles.meterBar,
              index < tier.bars ? styles.filled : undefined,
            )}
            style={{ height }}
          />
        ))}
      </span>
    </Notice>
  );
}
