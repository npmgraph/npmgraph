import { usePinch } from '@use-gesture/react';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import { $optional } from 'select-dom';
import { cn } from '../../lib/dom.ts';
import * as appStyles from '../App/App.module.scss';
import * as styles from './GraphDiagram.module.scss';
import { getFitScale, type Viewport } from './viewport-util.ts';

// The sizer gives the scroll area the scaled size of the content, which is only scaled visually
function scaleContent(
  sizer: HTMLElement,
  content: HTMLElement,
  scale: number,
  isPage: boolean,
) {
  const width = content.offsetWidth * scale;
  sizer.style.width = `${width}px`;
  sizer.style.height = `${content.offsetHeight * scale}px`;
  content.style.transform = `scale(${scale})`;

  // The page has to be as wide as the graph for the sticky header to stay in place
  if (isPage) {
    document.documentElement.style.setProperty('--graph-width', `${width}px`);
  }
}

/**
Scrolls natively, only the pinch gesture is handled here.
With `isPage` it's the page that scrolls, below the sticky header.
The ref implements the parts of the `react-zoom-pan-pinch` controls that the viewport helpers use.
*/
export default function NativeViewport({
  ref,
  minScale,
  maxScale,
  isPage,
  onScaleChange,
  children,
}: {
  ref: Ref<Viewport>;
  minScale: number;
  maxScale: number;
  isPage: boolean;
  onScaleChange: (scale: number) => void;
  children: ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);
  const positionRef = useRef({ left: 0, top: 0 });
  const isShownRef = useRef(false);

  // Effect: Keep the scroll area in sync with the size of the graph
  useEffect(() => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const observer = new ResizeObserver(() => {
      scaleContent(sizer, content, scaleRef.current, isPage);

      // The page is shared with the tabs, which move it while the graph is hidden
      const isShown = content.offsetWidth > 0;
      if (isPage && isShown && !isShownRef.current) {
        window.scrollTo({ ...positionRef.current, behavior: 'instant' });
      }

      isShownRef.current = isShown;
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--graph-width');
    };
  }, [isPage]);

  // Effect: Only the screen below the sticky header is visible, and the page position is remembered
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) {
      return;
    }

    const header = $optional(`.${appStyles.stickyTop}`);
    const update = () => {
      const top = header?.offsetHeight ?? 0;
      frame.style.top = `${top}px`;
      frame.style.height = `calc(100svh - ${top}px)`;
    };

    const save = () => {
      if (isShownRef.current) {
        positionRef.current = { left: window.scrollX, top: window.scrollY };
      }
    };

    const observer = new ResizeObserver(update);
    if (header) {
      observer.observe(header);
    }

    update();
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', save);
    };
  }, [isPage]);

  useImperativeHandle(ref, () => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const view = isPage ? frameRef.current! : wrapperRef.current!;
    const scroller = isPage ? globalThis : view;

    // Where the corner of the graph is, relative to what's visible
    const getPosition = () => {
      const viewBox = view.getBoundingClientRect();
      const box = content.getBoundingClientRect();
      return [box.left - viewBox.left, box.top - viewBox.top] as const;
    };

    const setTransform: Viewport['setTransform'] = async (
      x,
      y,
      scale,
      animationTime = 0,
    ) => {
      const isZoom = scale !== scaleRef.current;
      scaleRef.current = scale;
      scaleContent(sizer, content, scale, isPage);
      onScaleChange(scale);

      // Scrolling to the same spot would interrupt a scroll in progress
      const [currentX, currentY] = getPosition();
      const left = currentX - x;
      const top = currentY - y;
      if (Math.abs(left) >= 1 || Math.abs(top) >= 1) {
        scroller.scrollBy({
          left,
          top,
          behavior: animationTime && !isZoom ? 'smooth' : 'instant',
        });
      }
    };

    return {
      instance: {
        wrapperComponent: view,
        contentComponent: content,
        get state() {
          const [positionX, positionY] = getPosition();
          return { scale: scaleRef.current, positionX, positionY };
        },
      },
      setTransform,
      async fitToView(options) {
        await setTransform(
          0,
          0,
          Math.min(options?.maxScale ?? 1, getFitScale(view, content) ?? 1),
        );
      },
    };
  }, [onScaleChange, isPage]);

  usePinch(
    ({ memo, offset, origin, last, event }) => {
      // Native scrolling would fight with the zoom
      if (event.cancelable) {
        event.preventDefault();
      }

      const [scale] = offset;
      const [x, y] = origin;
      const content = contentRef.current!;
      const box = content.getBoundingClientRect();

      // The point of the graph between the fingers, which has to stay there
      const anchor: [number, number] = memo ?? [
        (x - box.left) / scaleRef.current,
        (y - box.top) / scaleRef.current,
      ];

      scaleRef.current = scale;
      scaleContent(sizerRef.current!, content, scale, isPage);

      const { left, top } = content.getBoundingClientRect();
      (isPage ? globalThis : wrapperRef.current!).scrollBy({
        left: left + anchor[0] * scale - x,
        top: top + anchor[1] * scale - y,
        behavior: 'instant',
      });

      if (last) {
        onScaleChange(scale);
      }

      return anchor;
    },
    {
      target: wrapperRef,
      from: () => [scaleRef.current, 0],
      scaleBounds: { min: minScale, max: maxScale },
      pointer: { touch: true },
      eventOptions: { passive: false },
    },
  );

  return (
    <div
      ref={wrapperRef}
      className={cn(styles.nativeViewport, { [styles.page]: isPage })}
    >
      {isPage && <div ref={frameRef} className={styles.nativeFrame} />}
      <div ref={sizerRef} className={styles.nativeSizer}>
        <div ref={contentRef} className={styles.nativeContent}>
          {children}
        </div>
      </div>
    </div>
  );
}
