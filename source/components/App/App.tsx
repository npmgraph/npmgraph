import { useEffect, useRef } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useActivity } from '../../hooks/useActivity.ts';
import useExternalInput from '../../hooks/useExternalInput.ts';
import { useIsTightScreen } from '../../hooks/useIsTightScreen.ts';
import useLocation, { isInputLocation } from '../../hooks/useLocation.ts';
import { useQuery } from '../../hooks/useQuery.ts';
import useReportOnly from '../../hooks/useReportOnly.ts';
import { useTab } from '../../hooks/useTab.ts';
import { useTabScroll } from '../../hooks/useTabScroll.ts';
import { PaneType } from '../../lib/constants.ts';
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
  const [currentLocation] = useLocation();
  const [isReportOnly] = useReportOnly();
  const [tab, , showGraph] = useTab();
  const isGraphVisible = isTightScreen && tab === PaneType.NONE;
  useExternalInput();

  // On mobile, show the graph when the user enters a query
  const queryKey = query.join(',');
  const previousQueryKeyRef = useRef(queryKey);
  useEffect(() => {
    if (previousQueryKeyRef.current === queryKey) {
      return;
    }

    previousQueryKeyRef.current = queryKey;
    if (queryKey !== '' && !isReportOnly && isInputLocation(currentLocation)) {
      showGraph();
    }
  }, [currentLocation, isReportOnly, queryKey, showGraph]);

  // On mobile the graph is a tab too, which shares the page's scroll with the others
  useTabScroll(
    'graph',
    queryKey,
    isTightScreen,
    isTightScreen && isGraphVisible && !isReportOnly && queryKey !== '',
  );

  if (query.length === 0) {
    return (
      <>
        <Flash />
        <Intro />
        <PreviewWidget />
      </>
    );
  }

  // On mobile the graph is a tab. It stays mounted when hidden, otherwise it'd be laid out again every time the user comes back to it.
  const isGraphHidden = isReportOnly || (isTightScreen && !isGraphVisible);

  return (
    <>
      <Flash />
      <div
        className={cn(styles.root, {
          [styles.loading]: activity.total > 0,
          [styles.graphScrolls]: isGraphVisible && !isReportOnly,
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
