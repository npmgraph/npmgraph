import {
  PaneType,
  PARAM_SECTION,
  PARAM_TAB,
  TAB_GRAPH,
  TIGHT_SCREEN_QUERY,
} from '../lib/constants.ts';
import useHashParam from './useHashParam.ts';
import { useIsTightScreen } from './useIsTightScreen.ts';
import { patchHash } from './useLocation.ts';

// On tight screens the graph and the inspector take turns, and `tab=graph` is the graph's turn
export function showGraph() {
  if (!globalThis.matchMedia(TIGHT_SCREEN_QUERY).matches) {
    return;
  }

  patchHash(parameters => {
    parameters.set(PARAM_TAB, TAB_GRAPH);
    parameters.delete(PARAM_SECTION);
  });
}

export function useIsGraphVisible() {
  const [tabParameter] = useHashParam(PARAM_TAB);
  const isTightScreen = useIsTightScreen();
  // A closed inspector leaves only the graph
  return (
    isTightScreen &&
    (tabParameter === TAB_GRAPH || tabParameter === PaneType.NONE)
  );
}
