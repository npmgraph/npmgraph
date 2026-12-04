import { useCallback, useSyncExternalStore } from 'react';
import type { GraphState } from './graph-types.ts';
import type Module from './Module.ts';

type GlobalState = {
  colorize?: string;
  graph: GraphState;
  // The info tab isn't stored in the URL, a link never opens it
  isInfoOpen: boolean;
  lastVisit: number;
  location: URL;
  selectedModules?: Map<string, Module>;
};

let globalState: GlobalState = {
  graph: {
    moduleInfos: new Map(),
    entryModules: new Set(),
    failedEntryModules: new Map(),
  },
  isInfoOpen: false,
  lastVisit: 0,
  location: new URL(location.href),
  selectedModules: new Map(),
};

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return globalState;
}

export function getGlobalState<T extends keyof GlobalState>(
  key: T,
): GlobalState[T] {
  return globalState[key];
}

export function setGlobalState<T extends keyof GlobalState>(
  key: T,
  value: GlobalState[T],
) {
  const current = globalState[key];
  if (value instanceof URL || value instanceof Location) {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- Works as expected
    if (String(value) === String(current)) {
      return;
    }
  } else if (globalState[key] === value) {
    return;
  }

  globalState = { ...globalState, [key]: value };
  for (const listener of listeners) {
    listener();
  }
}

export function useGlobalState<T extends keyof GlobalState>(
  key: T,
): [GlobalState[T], (value: GlobalState[T]) => void] {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  const setValue = useCallback(
    (value: GlobalState[T]) => {
      setGlobalState(key, value);
    },
    [key],
  );

  return [snapshot[key], setValue];
}
