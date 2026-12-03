import {
  PaneType,
  PARAM_HIDE,
  PARAM_SECTION,
  PARAM_TAB,
  type PaneTypes,
} from '../lib/constants.ts';
import { useGlobalState } from '../lib/GlobalStore.ts';
import useHashParam from './useHashParam.ts';
import { useIsTightScreen } from './useIsTightScreen.ts';
import { patchHash } from './useLocation.ts';
import { useQuery } from './useQuery.ts';

const tabs = new Set<string>([
  PaneType.REPORT,
  PaneType.MODULE,
  PaneType.VIEW,
  PaneType.NONE,
]);

// The tab to show until the user picks one
function useDefaultTab(): PaneTypes {
  const [query] = useQuery();
  const isTightScreen = useIsTightScreen();
  if (query.length === 0) {
    return PaneType.INFO;
  }

  // On tight screens the graph and the inspector take turns, and a query starts with the graph
  return isTightScreen ? PaneType.NONE : PaneType.REPORT;
}

// The `tab` hash param stores the user's tab. Without it, the tab follows the default.
export function useTab() {
  const [tabParameter] = useHashParam(PARAM_TAB);
  const [isInfoOpen, setInfoOpen] = useGlobalState('isInfoOpen');
  const isTightScreen = useIsTightScreen();
  const defaultTab = useDefaultTab();
  // The info tab is hidden on tight screens
  const tab =
    isInfoOpen && !isTightScreen
      ? PaneType.INFO
      : tabParameter !== undefined && tabs.has(tabParameter)
        ? (tabParameter as PaneTypes)
        : defaultTab;

  // Show a tab (`null` goes back to the default one): leave the report-only view and drop the section of the previous tab
  // `PaneType.NONE` closes the inspector instead, which leaves only the graph on tight screens
  const selectTab = (nextTab: PaneTypes | null) => {
    patchHash(parameters => {
      if (nextTab === null) {
        parameters.delete(PARAM_TAB);
      } else if (nextTab !== PaneType.INFO) {
        parameters.set(PARAM_TAB, nextTab);
      }

      parameters.delete(PARAM_HIDE);
      if (nextTab !== tab) {
        parameters.delete(PARAM_SECTION);
      }
    });
    setInfoOpen(nextTab === PaneType.INFO);
  };

  // Closing the inspector leaves only the graph on tight screens
  const showGraph = () => {
    if (isTightScreen) {
      selectTab(PaneType.NONE);
    }
  };

  return [tab, selectTab, showGraph] as const;
}
