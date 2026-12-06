import { useMemo } from 'react';
import { parseCommaList } from '../lib/array-utility.ts';
import { PARAM_COLLAPSE } from '../lib/constants.ts';
import useHashParameter from './useHashParameter.ts';

export default function useCollapse() {
  const [value, setValue] = useHashParameter(PARAM_COLLAPSE);
  const excludes = useMemo(() => parseCommaList(value).toSorted(), [value]);

  return [
    excludes,
    function (newExcludes: string[]) {
      setValue(newExcludes.toSorted().join(','));
    },
  ] as const;
}
