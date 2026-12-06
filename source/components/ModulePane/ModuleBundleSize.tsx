import { Suspense, use } from 'react';
import simplur from 'simplur';
import usePromise from '../../hooks/usePromise.ts';
import type { BundlePhobiaData } from '../../lib/fetch-types.ts';
import fetchJson from '../../lib/fetchJson.ts';
import HttpError from '../../lib/HttpError.ts';
import type Module from '../../lib/Module.ts';
import { hasTreemap } from '../../lib/treemap-utility.ts';
import { ExternalLink } from '../ui/ExternalLink.tsx';
import { ModuleBundleStats } from './ModuleBundleStats.tsx';
import { ModuleTreeMap } from './ModuleTreeMap.tsx';

export default function ModuleBundleSize({ module }: { module: Module }) {
  if (module.isLocal) {
    return 'Loading bundle size…';
  }

  const { name, version } = module.package;

  return <RemoteModuleBundleSize name={name} version={version} />;
}

async function describeError(error: unknown): Promise<string> {
  const cause = error instanceof Error ? error.cause : error;
  if (cause instanceof HttpError && cause.response) {
    try {
      type BundlePhobiaError = { error?: { code?: string; message?: string } };

      // BundlePhobia explains failed builds in the response body
      const body = (await cause.response.json()) as BundlePhobiaError;
      if (body.error?.message) {
        return `${body.error.code ?? cause.message}: ${body.error.message}`;
      }
    } catch {
      // Not JSON, so the status is all there is
    }
  }

  return cause instanceof Error ? cause.message : String(cause);
}

// The error is returned as text, to be shown by the consumer
async function loadBundleInfo(
  apiUrl: string,
): Promise<BundlePhobiaData | string> {
  try {
    return await fetchJson<BundlePhobiaData>(apiUrl, {
      silent: true,
      timeout: 5000,
    });
  } catch (error) {
    return describeError(error);
  }
}

function RemoteModuleBundleSize({
  name,
  version,
}: {
  name: string;
  version: string;
}) {
  const pn = encodeURIComponent(`${name}@${version}`);
  const bpUrl = `https://bundlephobia.com/result?p=${pn}`;
  const bpApiUrl = `https://bundlephobia.com/api/size?package=${pn}`;

  const bundleInfoPromise = usePromise(bpApiUrl, async () =>
    loadBundleInfo(bpApiUrl),
  );

  return (
    <Suspense fallback="Loading bundle size…">
      <BundleInfo promise={bundleInfoPromise} bpUrl={bpUrl} />
    </Suspense>
  );
}

function BundleInfo({
  promise,
  bpUrl,
}: {
  promise: Promise<BundlePhobiaData | string>;
  bpUrl: string;
}) {
  const bundleInfo = use(promise);

  if (typeof bundleInfo === 'string') {
    return `Bundle size not available: ${bundleInfo}`;
  }

  return (
    <>
      <ModuleBundleStats bundleInfo={bundleInfo} />
      {hasTreemap(bundleInfo) ? (
        <>
          <ModuleTreeMap data={bundleInfo} />
          <p>
            Data source: <ExternalLink href={bpUrl}>BundlePhobia</ExternalLink>
          </p>
        </>
      ) : bundleInfo.dependencyCount > 0 ? (
        <p>
          <ExternalLink href={bpUrl}>BundlePhobia</ExternalLink> has no size
          breakdown for its{' '}
          {simplur`${bundleInfo.dependencyCount} dependenc[y|ies]`}.
        </p>
      ) : null}
    </>
  );
}
