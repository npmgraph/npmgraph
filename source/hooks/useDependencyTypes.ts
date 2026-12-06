import { useMemo } from 'react';
import { parseCommaList } from '../lib/array-utility.ts';
import { PARAM_DEPENDENCIES } from '../lib/constants.ts';
import type { DependencyKey } from '../lib/graph-utility.ts';
import useHashParameter from './useHashParameter.ts';

/** The types of dependencies to include in the graph. The set is stable, so it can be used in effects. */
export default function useDependencyTypes() {
  const [dependencyTypes] = useHashParameter(PARAM_DEPENDENCIES);

  return useMemo(() => {
    const extra = parseCommaList(dependencyTypes).toSorted() as DependencyKey[];
    return new Set<DependencyKey>([
      'dependencies',
      'optionalDependencies',
      ...extra,
    ]);
  }, [dependencyTypes]);
}
