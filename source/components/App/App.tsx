import { useEffect, useRef } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useActivity } from '../../hooks/useActivity.ts';
import useExternalInput from '../../hooks/useExternalInput.ts';
import { showGraph, useIsGraphVisible } from '../../hooks/useGraphVisible.ts';
import useHashParam from '../../hooks/useHashParam.ts';
import { useIsTightScreen } from '../../hooks/useIsTightScreen.ts';
import useLocation, { isInputLocation } from '../../hooks/useLocation.ts';
import { useQuery } from '../../hooks/useQuery.ts';
import useReportOnly from '../../hooks/useReportOnly.ts';
import { useTab } from '../../hooks/useTab.ts';
import { PARAM_TAB } from '../../lib/constants.ts';
import { cn } from '../../lib/dom.ts';
import AppHeader from '../AppHeader.tsx';
import ErrorFallback from '../ErrorFallback.tsx';
import Flash from '../Flash/Flash.tsx';
import GraphDiagram from '../GraphDiagram/GraphDiagram.tsx';
import ErrorsBox from '../InfoPane/ErrorsBox.tsx';
import Inspector from '../Inspector.tsx';
import Intro from '../Intro.tsx';
import PreviewWidget from '../PreviewWidget.tsx';
import Tabs from '../ui/Tabs.tsx';
import * as styles from './App.module.scss';
import { Loader } from './Loader.tsx';

export default function App() {
  const activity = useActivity();
  const [query] = useQuery();
  const isTightScreen = useIsTightScreen();
  const isGraphVisible = useIsGraphVisible();
  const [tabParameter] = useHashParam(PARAM_TAB);
  const [currentLocation] = useLocation();
  const [isReportOnly] = useReportOnly();
  const [tab] = useTab();
  useExternalInput();

  // On mobile, show the graph when the query changes, and when a query opens
  // without a tab. Deep links to a tab show that tab instead.
  const queryKey = query.join(',');
  const previousQueryKeyRef = useRef<string>(undefined);
  useEffect(() => {
    if (previousQueryKeyRef.current === queryKey) {
      return;
    }

    const isInitial = previousQueryKeyRef.current === undefined;
    previousQueryKeyRef.current = queryKey;
    if (
      isTightScreen &&
      queryKey !== '' &&
      !isReportOnly &&
      (isInitial
        ? tabParameter === undefined
        : isInputLocation(currentLocation))
    ) {
      showGraph();
    }
  }, [currentLocation, isReportOnly, isTightScreen, queryKey, tabParameter]);

  if (query.length === 0) {
    return (
      <>
        <Flash />
        <Intro />
        <PreviewWidget />
      </>
    );
  }

  // On mobile the graph is a tab. It stays mounted when hidden, otherwise
  // it'd be laid out again every time the user comes back to it.
  const isGraphHidden = isReportOnly || (isTightScreen && !isGraphVisible);

  return (
    <>
      <Flash />
      <div
        className={cn(styles.root, {
          [styles.loading]: activity.total > 0,
          [styles.fixedHeight]:
            isTightScreen && isGraphVisible && !isReportOnly,
        })}
      >
        <div className={styles.stickyTop}>
          <AppHeader />
          {isTightScreen && <Tabs />}
        </div>
        {/* On tight screens the inspector can be hidden, the errors can't */}
        {isTightScreen && <ErrorsBox />}
        {activity.total > 0 ? <Loader activity={activity} /> : null}
        <main className={styles.content}>
          <div className={styles.graph} hidden={isGraphHidden}>
            <GraphDiagram />
          </div>
          <ErrorBoundary FallbackComponent={ErrorFallback} resetKeys={[tab]}>
            <Inspector />
          </ErrorBoundary>
        </main>
        <PreviewWidget />
      </div>
    </>
  );
}
