import { usePinch } from '@use-gesture/react';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
  type Ref,
} from 'react';
import { $optional } from 'select-dom';
import * as appStyles from '../App/App.module.scss';
import * as styles from './GraphDiagram.module.scss';
import { getFitScale, type Viewport } from './viewport-util.ts';

// The sizer gives the page the scaled size of the content, which is only scaled visually
function scaleContent(sizer: HTMLElement, content: HTMLElement, scale: number) {
  // While the graph is hidden, the page keeps its size so that a scroll position can be restored
  if (content.offsetWidth === 0) {
    return;
  }

  const width = content.offsetWidth * scale;
  sizer.style.width = `${width}px`;
  sizer.style.height = `${content.offsetHeight * scale}px`;
  content.style.transform = `scale(${scale})`;

  // The page has to be as wide as the graph for the sticky header to stay in place
  document.documentElement.style.setProperty('--graph-width', `${width}px`);
}

/**
The page scrolls natively below the sticky header, only the pinch gesture is handled here.
The ref implements the parts of the `react-zoom-pan-pinch` controls that the viewport helpers use.
*/
export default function NativeViewport({
  ref,
  minScale,
  maxScale,
  onScaleChange,
  children,
}: {
  ref: Ref<Viewport>;
  minScale: number;
  maxScale: number;
  onScaleChange: (scale: number) => void;
  children: ReactNode;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);

  // Effect: Keep the page in sync with the size of the graph
  useEffect(() => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const observer = new ResizeObserver(() => {
      scaleContent(sizer, content, scaleRef.current);
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--graph-width');
    };
  }, []);

  // Effect: Only the screen below the sticky header is visible
  useEffect(() => {
    const frame = frameRef.current!;
    const header = $optional(`.${appStyles.stickyTop}`);
    const update = () => {
      const top = header?.offsetHeight ?? 0;
      frame.style.top = `${top}px`;
      frame.style.height = `calc(100svh - ${top}px)`;
    };

    const observer = new ResizeObserver(update);
    if (header) {
      observer.observe(header);
    }

    update();
    return () => {
      observer.disconnect();
    };
  }, []);

  useImperativeHandle(ref, () => {
    const sizer = sizerRef.current!;
    const content = contentRef.current!;
    const frame = frameRef.current!;

    // Where the corner of the graph is, relative to what's visible
    const getPosition = () => {
      const view = frame.getBoundingClientRect();
      const box = content.getBoundingClientRect();
      return [box.left - view.left, box.top - view.top] as const;
    };

    const setTransform: Viewport['setTransform'] = async (
      x,
      y,
      scale,
      animationTime = 0,
    ) => {
      const isZoom = scale !== scaleRef.current;
      scaleRef.current = scale;
      scaleContent(sizer, content, scale);
      onScaleChange(scale);

      // Scrolling to the same spot would interrupt a scroll in progress
      const [currentX, currentY] = getPosition();
      const left = currentX - x;
      const top = currentY - y;
      if (Math.abs(left) >= 1 || Math.abs(top) >= 1) {
        window.scrollBy({
          left,
          top,
          behavior: animationTime && !isZoom ? 'smooth' : 'instant',
        });
      }
    };

    return {
      instance: {
        wrapperComponent: frame,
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
          Math.min(options?.maxScale ?? 1, getFitScale(frame, content) ?? 1),
        );
      },
    };
  }, [onScaleChange]);

  usePinch(
    ({ first, last, memo, offset, origin, event }) => {
      // Native scrolling would fight with the zoom
      if (event.cancelable) {
        event.preventDefault();
      }

      const [scale] = offset;
      const [x, y] = origin;
      const content = contentRef.current!;
      const root = document.documentElement;

      // Where a pinch started
      type PinchStart = {
        isTouch: boolean;
        // The point of the graph between the fingers
        anchorX: number;
        anchorY: number;
        // The position of the graph in the page
        left: number;
        top: number;
      };

      let start: PinchStart = memo;
      if (first) {
        // Not cancelable if the page was already scrolling
        const isTouch = event.type.startsWith('touch');
        if (isTouch) {
          root.style.overflow = 'hidden';
        }

        // The point of the graph between the fingers has to stay there
        const box = content.getBoundingClientRect();
        start = {
          isTouch,
          anchorX: (x - box.left) / scaleRef.current,
          anchorY: (y - box.top) / scaleRef.current,
          left: box.left + window.scrollX,
          top: box.top + window.scrollY,
        };
      }

      // While touching, only the transform changes. The page is resized and scrolled at the end.
      const translateX =
        x - start.anchorX * scale - (start.left - window.scrollX);
      const translateY =
        y - start.anchorY * scale - (start.top - window.scrollY);
      content.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;

      if (last) {
        if (start.isTouch) {
          root.style.removeProperty('overflow');
        }

        scaleRef.current = scale;
        scaleContent(sizerRef.current!, content, scale);

        const { left, top } = content.getBoundingClientRect();
        window.scrollBy({
          left: left + start.anchorX * scale - x,
          top: top + start.anchorY * scale - y,
          behavior: 'instant',
        });
        onScaleChange(scale);
      }

      return start;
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
    <div ref={wrapperRef} className={styles.nativeViewport}>
      <div ref={frameRef} className={styles.nativeFrame} />
      <div ref={sizerRef} className={styles.nativeSizer}>
        <div ref={contentRef} className={styles.nativeContent}>
          {children}
        </div>
      </div>
    </div>
  );
}
