import { setGlobalState, useGlobalState } from '../lib/GlobalStore.ts';
import { syncPackagesHash } from '../lib/ModuleCache.ts';
import { urlPatch } from '../lib/url-utility.ts';
import { getActivity } from './useActivity.ts';

const inputLocations = new WeakSet<URL>();

function handleLocationUpdate() {
  syncPackagesHash();
  setGlobalState('location', new URL(location.href));
}

globalThis.addEventListener('hashchange', handleLocationUpdate);
globalThis.addEventListener('popstate', handleLocationUpdate);

export function patchLocation(
  urlParts: Partial<URL>,
  shouldReplace: boolean,
  // Whether the user just entered something, as opposed to e.g. clicking the graph
  { isInput = false } = {},
) {
  const url = urlPatch(urlParts);
  if (isInput) {
    inputLocations.add(url);
  }

  Object.freeze(url);

  // Nothing is going to change (e.g. querying the same module twice), so make
  // sure there's some feedback
  if (isInput && url.href === location.href) {
    getActivity()?.startFor('Loading');
  }

  // Assign url directly to the location field
  if (shouldReplace) {
    history.replaceState({}, '', url);
  } else {
    history.pushState({}, '', url);
  }

  // ... and also update our global cache of the value (notifies listeners)
  setGlobalState('location', url);
}

export function isInputLocation(url: URL) {
  return inputLocations.has(url);
}

// Change the hash parameters. It reads the current hash, so updates never undo each other
export function patchHash(
  update: (parameters: URLSearchParams) => void,
  shouldReplace = true,
) {
  // eslint-disable-next-line byo/no-direct-location-hash -- The one place that reads it
  const parameters = new URLSearchParams(location.hash.slice(1));
  update(parameters);
  patchLocation({ hash: parameters.toString() }, shouldReplace);
}

export default function useLocation() {
  const [href] = useGlobalState('location');

  return [href] as const;
}
